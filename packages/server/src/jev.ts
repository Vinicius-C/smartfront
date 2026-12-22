import type { OperationMeta, OperationParam, WireMessage } from '@smartfront/core';
import { lexicalRouter, type DirectAction, type RouteInput, type RouteResult, type OperationRouter } from './router';
import { resolveSource } from './source';

export interface JevRouterOptions {
  /** OpenRouter API key (the same one used for the LLM). */
  apiKey: string;
  /** Default `typesafe/jev-1.13`. Pin a version: probability thresholds drift between versions. */
  model?: string;
  /** Default `https://openrouter.ai/api` (the decisions endpoint lives under `/alpha/decisions`). */
  baseUrl?: string;
  /** Operations at or above this probability get their full schema sent to the LLM. Default 0.1. */
  minProbability?: number;
  /** Max operations sent with full schema. Default 3. */
  maxCandidates?: number;
  /** If the top choice is below this, Jev is unsure: every operation goes to the LLM. Default 0.35. */
  uncertainBelow?: number;
  /** Router used when Jev fails or times out. Default: lexical. */
  fallback?: OperationRouter;
  /** Default 4000 ms per Jev call. */
  timeoutMs?: number;
  /**
   * Let Jev also decide the parameters and run the action without the LLM when every parameter
   * comes from a closed set (enum, boolean, `@source` list, or an optional value left out). Default true.
   */
  direct?: boolean;
  /** Minimum operation probability to try the direct path. Default 0.75. */
  directAbove?: number;
  /** Minimum probability for every parameter answer on the direct path. Default 0.7. */
  paramAbove?: number;
  /** Above this probability the message may ask for several things, so the LLM handles it. Default 0.3. */
  multiAbove?: number;
  /** `@source` lists longer than this go to the LLM instead. Default 300. */
  maxSourceOptions?: number;
}

const QUESTION = '__question';
const CHITCHAT = '__chitchat';
const NONE = '__none';

/**
 * Stage-1 router backed by TypeSafe's Jev, a decision model that answers typed questions with
 * calibrated probabilities.
 *
 * Call 1 picks the operation (or "question" / "chit-chat"). If that is confident and every parameter
 * of the operation comes from a closed set, call 2 asks one question per parameter; when all answers
 * are confident the action runs with no LLM call at all. Otherwise Jev's guesses go to the LLM as hints.
 */
export function jevRouter(options: JevRouterOptions): OperationRouter {
  const {
    apiKey,
    model = 'typesafe/jev-1.13',
    baseUrl = 'https://openrouter.ai/api',
    minProbability = 0.1,
    maxCandidates = 3,
    uncertainBelow = 0.35,
    fallback = lexicalRouter(),
    timeoutMs = 4000,
    direct = true,
  } = options;

  const connection = { apiKey, model, baseUrl, timeoutMs };
  const resolveParams = parameterResolver(connection, options);

  return async (input: RouteInput): Promise<RouteResult> => {
    if (!input.operations.length) return { operations: [], by: 'jev (no operations)' };
    const state = conversationState(input);

    // Call 1: which operation? Plus: does the message ask for several things at once?
    let routing: JevExchange;
    try {
      routing = await callJev(connection, state, {
        route: routeQuestion(input.operations),
        multi: { type: 'noul', instructions: "Does the user's latest `message` ask the app to do two or more different things?" },
      }, input.signal);
    } catch (err) {
      input.signal?.throwIfAborted();
      const error = err instanceof Error ? err.message : String(err);
      console.warn('[smartfront] Jev router failed; using fallback.');
      const result = await fallback(input);
      return { ...result, by: `${result.by} (jev failed)`, meta: { ...result.meta, error, ...(err as JevError).exchange } };
    }

    const { ranked, topKey, topP, multi, probabilities } = rankRoute(routing);
    const meta: Record<string, unknown> = {
      model: routing.model,
      cost: routing.cost,
      multi,
      request: routing.request,
      response: routing.response,
    };
    const base = { confidence: topP, scores: probabilities, meta };

    if (topP < uncertainBelow) return { ...base, operations: input.operations, by: 'jev (uncertain)' };

    const byName = new Map(input.operations.map((uc) => [uc.name, uc]));
    const operations = ranked
      .filter(([key, p]) => byName.has(key) && p >= minProbability)
      .slice(0, maxCandidates)
      .map(([key]) => byName.get(key)!);
    const intent = topKey === QUESTION ? 'question' : topKey === CHITCHAT ? 'chitchat' : 'action';
    const result: RouteResult = { ...base, operations, intent, by: 'jev' };

    const top = byName.get(topKey);
    if (direct && top) result.direct = await resolveParams(top, topP, multi, input, state, meta);
    return result;
  };
}

function rankRoute(routing: JevExchange) {
  const route = routing.answers.route;
  const probabilities: Record<string, number> = route.probabilities ?? {};
  const ranked = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
  const [topKey, topP] = ranked[0] ?? [route.choice, Number(route.confidence ?? 0)];
  const multi = Number(routing.answers.multi?.noul ?? 0);
  return { ranked, topKey, topP, multi, probabilities };
}

/** Call 2: let Jev pick every parameter value, when they all come from closed sets. */
function parameterResolver(connection: JevConnection, options: JevRouterOptions) {
  const {
    directAbove = 0.75,
    paramAbove = 0.7,
    multiAbove = 0.3,
    maxSourceOptions = 300,
  } = options;

  return async function resolveParams(
    uc: OperationMeta,
    operationP: number,
    multi: number,
    input: RouteInput,
    state: Record<string, unknown>,
    meta: Record<string, unknown>,
  ): Promise<DirectAction> {
    const out: DirectAction = { operation: uc.name, args: {}, complete: false, guesses: {} };
    if (operationP < directAbove) return { ...out, reason: `operation probability ${operationP.toFixed(2)} < ${directAbove}` };
    if (multi > multiAbove) return { ...out, reason: `message may ask for several things (${multi.toFixed(2)})` };

    const plans: AskPlan[] = [];
    for (const param of uc.params) {
      const plan = planParam(param, uc, input.context ?? {}, maxSourceOptions);
      if (plan.kind === 'llm') return { ...out, reason: `"${param.name}" needs a free-text value` };
      plans.push(plan);
    }
    if (!plans.length) return { ...out, complete: true, reason: 'no parameters' };

    const start = Date.now();
    let answers: Record<string, JevAnswer>;
    try {
      const questions = Object.fromEntries(plans.map((plan) => [plan.param.name, plan.question]));
      const ex = await callJev(connection, state, questions, input.signal);
      answers = ex.answers;
      meta.params = { ms: Date.now() - start, cost: ex.cost, request: ex.request, response: ex.response };
    } catch (err) {
      input.signal?.throwIfAborted();
      const error = err instanceof Error ? err.message : String(err);
      meta.params = { ms: Date.now() - start, error, ...(err as JevError).exchange };
      return { ...out, reason: `parameter call failed: ${error}` };
    }

    return resolveAnswers(out, plans, answers, paramAbove);
  };
}

function resolveAnswers(out: DirectAction, plans: AskPlan[], answers: Record<string, JevAnswer>, paramAbove: number): DirectAction {
  const problems: string[] = [];
  for (const plan of plans) {
    const name = plan.param.name;
    const answer = answers[name];

    if (plan.kind === 'presence') {
      const { given, guess } = presenceGuess(answer);
      out.guesses![name] = guess;
      if (given > 1 - paramAbove) problems.push(`"${name}" may be given as free text (${given.toFixed(2)})`);
      continue;
    }

    const { key, p } = selectedChoice(answer);
    if (key === NONE) {
      out.guesses![name] = { value: '(not given)', p };
      if (needsValue(plan.param)) problems.push(`"${name}" not given`);
      else if (p < paramAbove) problems.push(`unsure whether "${name}" is given (${p.toFixed(2)})`);
      continue;
    }
    const value = plan.values.get(key);
    out.guesses![name] = { value: value ?? key, p };
    if (value === undefined) problems.push(`unexpected answer for "${name}"`);
    else if (p < paramAbove) problems.push(`unsure about "${name}" (${p.toFixed(2)})`);
    else out.args[name] = value;
  }

  return problems.length ? { ...out, reason: problems.join('; ') } : { ...out, complete: true };
}

function presenceGuess(answer: JevAnswer) {
  const given = Number(answer?.noul ?? 1);
  const guess = { value: given >= 0.5 ? '(given)' : '(not given)', p: Math.max(given, 1 - given) };
  return { given, guess };
}

function selectedChoice(answer: JevAnswer) {
  const key = answer?.choice ?? '';
  const p = Number(answer?.probabilities?.[key] ?? answer?.confidence ?? 0);
  return { key, p };
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

type JevQuestion =
  | { type: 'choice'; instructions: string; criteria: Record<string, string> }
  | { type: 'noul'; instructions: string };

type AskPlan =
  | { kind: 'choice'; param: OperationParam; question: JevQuestion; values: Map<string, unknown> }
  | { kind: 'presence'; param: OperationParam; question: JevQuestion };
type ParamPlan = AskPlan | { kind: 'llm'; param: OperationParam };

function needsValue(param: OperationParam) {
  return param.required && param.default === undefined;
}

function routeQuestion(operations: OperationMeta[]): JevQuestion {
  const criteria: Record<string, string> = {};
  for (const uc of operations) {
    const examples = uc.examples.slice(0, 3).map((e) => `"${e}"`).join('; ');
    criteria[uc.name] = clip(`${uc.description || uc.name}${examples ? ` Examples: ${examples}` : ''}`, 400);
  }
  criteria[QUESTION] = 'The user asks about the data shown in the app or how to use it, without asking to change anything.';
  criteria[CHITCHAT] = 'Greetings, thanks, small talk, opinions, or a request that none of the other options can do.';
  return {
    type: 'choice',
    instructions:
      'What does the user want the app to do with their latest `message`? Use `conversation` for context: short replies ' +
      '("yes", "the second one", "tomorrow") usually continue the previous topic. If `pending` is present and `message` ' +
      'supplies the missing details, choose that pending option.',
    criteria,
  };
}

/** Decides how Jev can answer a parameter: pick from a list, check presence, or leave it to the LLM. */
function planParam(p: OperationParam, uc: OperationMeta, context: Record<string, unknown>, maxOptions: number): ParamPlan {
  const intro = `The user wants to: ${uc.description || uc.name}`;
  const what = `"${p.name}"${p.description ? ` (${p.description})` : ''}`;
  if (p.source && p.type !== 'free-text') {
    const instructions = `${intro} Which item is ${what}? Resolve references such as "it" or "that one" with \`conversation\`.`;
    return sourcePlan(p, resolveSource(context, p.source), maxOptions, instructions);
  }

  if (p.enum || p.type === 'boolean') {
    return choicePlan(p, `${intro} Which value of ${what} does the latest \`message\` ask for?`);
  }

  // Free text / numbers: Jev can't produce the value, only tell whether it was given.
  if (needsValue(p)) return { kind: 'llm', param: p };
  return {
    kind: 'presence',
    param: p,
    question: { type: 'noul', instructions: `${intro} Does the latest \`message\` specify a value for ${what}?` },
  };
}

function sourcePlan(p: OperationParam, items: ReturnType<typeof resolveSource>, maxOptions: number, instructions: string): ParamPlan {
  if (!items?.length || items.length > maxOptions) return { kind: 'llm', param: p };
  const values = new Map<string, unknown>();
  const criteria: Record<string, string> = {};
  for (const item of items) {
    const key = String(item.value);
    if (key.startsWith('__') || values.has(key)) continue;
    values.set(key, item.value);
    criteria[key] = item.label;
  }
  criteria[NONE] = 'None of these: the message does not clearly refer to one of them.';
  return { kind: 'choice', param: p, values, question: { type: 'choice', instructions, criteria } };
}

function choicePlan(p: OperationParam, instructions: string): AskPlan {
  const none =
    needsValue(p)
      ? `The message and conversation do not say which ${p.name} to use.`
      : `The message does not mention ${p.name}${p.default !== undefined ? `, so the default ${JSON.stringify(p.default)} applies` : ''}.`;
  const options: unknown[] = p.enum ?? [true, false];
  const values = new Map(options.map((v) => [String(v), v]));
  const criteria: Record<string, string> = {};
  for (const v of options) criteria[String(v)] = p.enum ? `${p.name} = ${JSON.stringify(v)}` : v ? `Yes: ${p.description || p.name}` : 'No';
  criteria[NONE] = none;
  return { kind: 'choice', param: p, values, question: { type: 'choice', instructions, criteria } };
}

function conversationState({ message, history, pending }: RouteInput): Record<string, unknown> {
  const state: Record<string, unknown> = {
    message,
    conversation: history.slice(-7, -1).map(describeTurn),
  };
  if (pending) state.pending = `Waiting for ${pending.missing.join(', ')} to run the "${pending.operation}" option.`;
  return state;
}

function describeTurn(m: WireMessage): string {
  if (m.role === 'user') return `user: ${clip(m.content, 300)}`;
  if (m.role === 'assistant') return `assistant: ${clip(m.content, 300)}`;
  return `app: ${m.results.map((r) => `${r.operation} ${r.ok ? 'done' : r.cancelled ? 'cancelled' : r.skipped ? 'skipped' : 'failed'}`).join(', ')}`;
}

function clip(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + '…' : s;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

interface JevAnswer { choice?: string; probabilities?: Record<string, number>; confidence?: number; noul?: number }
interface JevResponse { answers: Record<string, JevAnswer>; model?: string; usage?: { cost?: number }; error?: { message?: string } }
interface JevExchange {
  answers: Record<string, JevAnswer>;
  model?: string;
  cost?: number;
  request: unknown;
  response: unknown;
}

type JevError = Error & { exchange?: { request: unknown; response?: unknown } };

interface JevConnection { apiKey: string; model: string; baseUrl: string; timeoutMs: number }

async function callJev(
  opts: JevConnection,
  state: Record<string, unknown>,
  questions: Record<string, JevQuestion>,
  signal?: AbortSignal,
): Promise<JevExchange> {
  const request = { model: opts.model, state, questions };
  const fail = (message: string, response?: unknown): never => {
    throw Object.assign(new Error(message), { exchange: { request, response } }) as JevError;
  };

  let data: JevResponse | null = null;
  try {
    const res = await fetch(`${opts.baseUrl.replace(/\/$/, '')}/alpha/decisions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${opts.apiKey}`, 'content-type': 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(opts.timeoutMs)]) : AbortSignal.timeout(opts.timeoutMs),
      body: JSON.stringify(request),
    });
    data = await res.json().catch(() => null) as JevResponse | null;
    if (!res.ok || data?.error) fail(data?.error?.message ?? `HTTP ${res.status}`, data);
  } catch (err) {
    if ((err as JevError).exchange) throw err;
    fail(err instanceof Error ? err.message : String(err));
  }

  return validateExchange(data, questions, request, fail);
}

function validateExchange(
  data: JevResponse | null,
  questions: Record<string, JevQuestion>,
  request: unknown,
  fail: (message: string, response?: unknown) => never,
): JevExchange {
  for (const [key, q] of Object.entries(questions)) {
    const a = data?.answers?.[key];
    const ok = q.type === 'choice' ? typeof a?.choice === 'string' && a.probabilities && typeof a.probabilities === 'object' : typeof a?.noul === 'number';
    if (!ok) fail(`unexpected response shape for "${key}"`, data);
  }
  if (!data) return fail("Empty Jev response");
  return { answers: data.answers, model: data.model, cost: data.usage?.cost, request, response: data };
}

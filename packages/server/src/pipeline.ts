import { chatRequestSchema, type ChatRequest, type OperationMeta } from '@smartfront/core';
import { HttpError } from './errors';
import { selectContexts } from './contextScope';
import type { SmartfrontServerOptions } from './options';
import type { OperationRouter, RouteResult } from './router';
import type { ValidateOptions } from './validate';

export interface ChatRun {
  req: ChatRequest;
  guard: 'strict' | 'no-guard';
  byName: Map<string, OperationMeta>;
  checks: ValidateOptions;
  maxActions: number;
  routed: RouteResult;
  shortlisted: OperationMeta[];
  others: OperationMeta[];
  contexts: ReturnType<typeof selectContexts>;
  questionGetsAll: boolean;
  routeStart: number;
  routeMs: number;
  llmCalls: Array<{ request: unknown; response: unknown; ms: number; retryReason?: string }>;
  llmStart: number;
  usage?: unknown;
}
export async function prepareChat(body: unknown, options: SmartfrontServerOptions, route: OperationRouter, signal?: AbortSignal): Promise<ChatRun> {
  const req = parseRequest(body);
  signal?.throwIfAborted();
  const guard = requestGuard(req, options);
  const byName = new Map(req.operations.map((operation) => [operation.name, operation]));
  const pendingMeta = req.pending ? byName.get(req.pending.operation) : undefined;
  const routeStart = Date.now();
  const routed = await route({ signal, message: lastUserText(req), history: req.messages,
    operations: req.operations, pending: pendingMeta ? req.pending : null, context: req.context });
  signal?.throwIfAborted();
  const routeMs = Date.now() - routeStart;
  const shortlisted = [...routed.operations];
  if (pendingMeta && !shortlisted.includes(pendingMeta)) shortlisted.push(pendingMeta);
  const others = req.operations.filter((operation) => !shortlisted.includes(operation));
  const questionGetsAll = routed.intent === 'question' && options.questionContexts !== 'scoped';
  const contexts = selectContexts(req.context, req.contextScopes, operationsInPlay(req, shortlisted), questionGetsAll);
  return { req, guard, byName, checks: { context: req.context, userText: guard === 'strict' ? userText(req) : undefined },
    maxActions: Math.min(5, Math.max(1, options.maxActions ?? 5)), routed, shortlisted, others, contexts,
    questionGetsAll, routeStart, routeMs, llmCalls: [], llmStart: 0 };
}
function parseRequest(body: unknown): ChatRequest {
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, 'Invalid versioned chat request', 'INVALID_REQUEST');
  return parsed.data;
}
function requestGuard(req: ChatRequest, options: SmartfrontServerOptions): 'strict' | 'no-guard' {
  const guard = req.guard === 'no-guard' ? 'no-guard' : 'strict';
  if (guard === 'no-guard' && options.allowNoGuard === false) throw new HttpError(403, 'This server only accepts guard mode "strict"');
  return guard;
}
function userText(req: ChatRequest): string {
  return req.messages.filter((message) => message.role === 'user').map((message) => message.content).join('\n');
}
function lastUserText(req: ChatRequest): string {
  const message = [...req.messages].reverse().find((entry) => entry.role === 'user');
  return message?.content ?? '';
}
function operationsInPlay(req: ChatRequest, shortlisted: OperationMeta[]): OperationMeta[] {
  const ran = new Set<string>();
  for (let index = req.messages.length - 1; index >= 0 && req.messages[index].role !== 'user'; index--) {
    const message = req.messages[index];
    if (message.role === 'assistant') for (const call of message.actions ?? []) ran.add(call.operation);
  }
  return [...shortlisted, ...req.operations.filter((operation) => ran.has(operation.name) && !shortlisted.includes(operation))];
}

import type { Intent, PendingAction, OperationMeta, WireMessage } from '@smartfront/core';

export interface RouteInput {
  signal?: AbortSignal;
  /** The latest user message. */
  message: string;
  /** Recent conversation, oldest first. */
  history: WireMessage[];
  operations: OperationMeta[];
  pending?: PendingAction | null;
  /** Live app state sent by the browser (used to resolve `@source` parameters). */
  context?: Record<string, unknown>;
}

/** A operation the router could fill in itself. */
export interface DirectAction {
  operation: string;
  /** Parameter values decided with enough confidence. */
  args: Record<string, unknown>;
  /** Every parameter is decided: the server runs the action without calling the LLM. */
  complete: boolean;
  /** Explicit single-operation selection; collect unresolved values in a local form. */
  form?: boolean;
  /** Why the LLM is (or isn't) still needed. */
  reason?: string;
  /** Best guess and its probability for each parameter; passed to the LLM as hints. */
  guesses?: Record<string, { value: unknown; p: number }>;
}

export interface RouteResult {
  /** Operations whose full schema goes to the LLM. Others are only listed by name. */
  operations: OperationMeta[];
  /** Set when the router is confident about the intent (e.g. plain chit-chat). */
  intent?: Intent;
  /** Probability of the top choice, 0..1. */
  confidence?: number;
  /** Probability per option (operation name, `question` or `chitchat`). */
  scores?: Record<string, number>;
  /** Which router produced this, for diagnostics (e.g. "jev", "lexical", "lexical (jev failed)"). */
  by: string;
  /** Extra diagnostics (model, cost...). */
  meta?: Record<string, unknown>;
  /** Set when the router also decided the parameters of the top operation. */
  direct?: DirectAction;
}

/**
 * Stage 1 of the pipeline: decides which operations are relevant before the (slower, pricier)
 * LLM runs, so its prompt only carries the schemas it needs.
 */
export type OperationRouter = (input: RouteInput) => RouteResult | Promise<RouteResult>;

/** Sends every operation to the LLM. Fine for small apps. */
export const allRouter: OperationRouter = ({ operations }) => ({ operations, by: 'all' });

export interface LexicalRouterOptions {
  /** Below this many operations nothing is filtered (the LLM sees them all). */
  threshold?: number;
  /** How many operations to keep when filtering. */
  topK?: number;
}

/**
 * Free, offline fallback: BM25 over each operation's name, description, params and examples.
 * Returns the full catalog when nothing matches (another language, chit-chat), because a missed
 * operation is worse than a longer prompt.
 */
export function lexicalRouter({ threshold = 20, topK = 8 }: LexicalRouterOptions = {}): OperationRouter {
  return ({ message, history, operations }) => {
    const by = 'lexical';
    const exact = operations.find((operation) => operation.name.toLowerCase() === message.trim().toLowerCase());
    if (exact) return { operations: [exact], intent: 'action', confidence: 1, by, meta: { multi: 0 }, direct: { operation: exact.name, args: {}, complete: !exact.params.length } };
    if (operations.length <= threshold) return { operations, by };

    const previousUser = history.filter((m) => m.role === 'user').slice(-2, -1).map((m) => (m as { content: string }).content);
    const queryTerms = [...new Set(tokenize([message, ...previousUser].join(' ')))];
    if (!queryTerms.length) return { operations, by };

    const docs = operations.map((uc) => tokenize(documentText(uc)));
    const avgLen = docs.reduce((sum, d) => sum + d.length, 0) / docs.length;
    const df = new Map<string, number>();
    for (const doc of docs) for (const term of new Set(doc)) df.set(term, (df.get(term) ?? 0) + 1);

    const k1 = 1.2;
    const b = 0.75;
    const scored = docs.map((doc, i) => {
      const tf = new Map<string, number>();
      for (const t of doc) tf.set(t, (tf.get(t) ?? 0) + 1);
      let score = 0;
      for (const term of queryTerms) {
        const f = tf.get(term);
        if (!f) continue;
        const n = df.get(term) ?? 0;
        const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * doc.length) / avgLen)));
      }
      return { uc: operations[i], score };
    });

    const hits = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    if (!hits.length) return { operations, by };
    return { operations: hits.slice(0, topK).map((h) => h.uc), by };
  };
}

function documentText(uc: OperationMeta): string {
  return [
    uc.name,
    uc.name, // name counts double
    uc.description,
    ...uc.params.map((p) => `${p.name} ${p.description} ${(p.enum ?? []).join(' ')}`),
    ...uc.examples,
  ].join(' ');
}

const STOPWORDS = new Set(
  'a an the to of in on at for and or is are be it this that my me i you please can could would with from by as do de da o os as um uma e para com por no na que'.split(' '),
);

export function tokenize(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2') // camelCase -> camel Case
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/** Deliberately tiny: only folds trailing-s plurals. */
function stem(t: string): string {
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

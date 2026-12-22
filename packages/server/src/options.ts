import type { OperationRouter } from './router';
import type { JevRouterOptions } from './jev';

export interface SmartfrontServerOptions {
  /** OpenRouter (or any OpenAI-compatible provider) API key. Never ship it to the browser. */
  apiKey: string;
  /** Default: `deepseek/deepseek-v4.1-flash` — fast and cheap. */
  model?: string;
  /** Default: `https://openrouter.ai/api/v1`. */
  baseUrl?: string;
  /** Shown to the model so it knows what app it lives in. */
  appName?: string;
  appDescription?: string;
  /** Extra rules appended to the system prompt (tone, domain vocabulary...). */
  instructions?: string;
  /**
   * Stage-1 router that picks the relevant operations before the LLM runs.
   * - `"jev"` (default on OpenRouter): TypeSafe's Jev decision model, fast and cheap, with probabilities.
   * - `"lexical"`: free offline keyword shortlist (only filters above 20 operations).
   * - `"all"`: no routing, the LLM sees every operation.
   * - or your own function (e.g. embeddings).
   */
  route?: 'jev' | 'lexical' | 'all' | OperationRouter;
  /** Tuning for the Jev router (model, thresholds...). */
  jev?: Omit<JevRouterOptions, 'apiKey'>;
  temperature?: number;
  maxTokens?: number;
  /** Context JSON beyond this size is truncated. Default 20000 chars. */
  maxContextChars?: number;
  /** Adds router/model diagnostics to responses and logs each turn. */
  debug?: boolean;
  /**
   * Whether browsers may send `guard: "no-guard"` (free text visible to the AI). Default true.
   * Set false to enforce `strict` for every client.
   */
  allowNoGuard?: boolean;
  /** Automatically collect unresolved parameters in forms. False enforces chat collection for all clients. Default true. */
  autoParameterForms?: boolean;
  /** Max actions the LLM may return in one answer; extra ones are dropped. Default 5. */
  maxActions?: number;
  /**
   * Which contexts a question gets. `all` (default): every context, since questions are answered
   * from data. `scoped`: same selection as actions (global + those of the shortlisted operations).
   */
  questionContexts?: 'all' | 'scoped';
}

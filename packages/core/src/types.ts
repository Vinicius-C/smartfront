/**
 * Parameter types supported in `@param {type}` declarations.
 * `free-text` is text the user types (a title, a search term). In `strict` guard mode its value must
 * be copied from the user's own messages, so the AI can't slip in text from anywhere else.
 */
export type ParamType = 'string' | 'free-text' | 'number' | 'integer' | 'boolean' | 'string[]' | 'number[]';

export type ParameterInputType = 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'date' | 'datetime-local' | 'email' | 'url' | 'tel';
export interface ParameterInputOptions {
  type: ParameterInputType;
  label?: string;
  placeholder?: string;
}
export type ParameterInput = ParameterInputType | ParameterInputOptions;

export interface OperationParam {
  name: string;
  type: ParamType;
  description: string;
  required: boolean;
  /** Finite set of allowed string or numeric values, including parsed literal unions. */
  enum?: Array<string | number>;
  default?: unknown;
  /** Presentation override; validation still uses the parameter's declared type. */
  input?: ParameterInput;
  /**
   * Dot-separated path into live context that supplies allowed values for this parameter.
   * When the path traverses an array, the remaining segments select a field from each item.
   * Lets the router pick the value without an LLM.
   */
  source?: string;
}

/** Static description of a operation, usually parsed from a `@operation` comment. */
export interface OperationMeta {
  name: string;
  description: string;
  params: OperationParam[];
  examples: string[];
  /** Ask the user to confirm before running (destructive actions). */
  confirm: boolean;
  /**
   * Risky action (`@danger`): the user must read a summary, wait `wait` seconds, then type `word`
   * before it runs. Implies `confirm`.
   */
  danger?: { word: string; wait: number };
  /** Groups this operation belongs to, declared with `@group`. Contexts can target a group. */
  groups?: string[];
}

/**
 * Who a context is for. Without a scope a context is global (sent with every message); with one,
 * it is sent to the LLM only when one of these operations, or a operation of one of these groups,
 * is in play for the message. Questions still receive every context.
 */
export interface ContextScope {
  operations?: string[];
  groups?: string[];
}

/** The optional second argument is true only when invoked by Smartfront's executor. */
export type OperationHandler<A = Record<string, unknown>> = (args: A, calledBySmartFront?: boolean, execution?: import('./conversation').OperationExecutionContext) => unknown | Promise<unknown>;

// ---------------------------------------------------------------------------
// Wire protocol between the browser client and the smartfront server handler.
// ---------------------------------------------------------------------------

export type Intent = 'action' | 'question' | 'chitchat';

/** An action the server wants the browser to run. */
export interface ActionCall {
  id: string;
  operation: string;
  args: Record<string, unknown>;
}

export interface ActionResult {
  id: string;
  operation: string;
  args: Record<string, unknown>;
  ok: boolean;
  /** Value returned by the handler (only sent when not undefined). */
  result?: unknown;
  error?: string;
  /** True when the user declined a confirmation prompt. */
  cancelled?: boolean;
  /** Not run because an earlier action in the same answer failed or was cancelled. */
  skipped?: boolean;
}

/** A operation the AI has picked but cannot run yet because parameters are missing. */
export interface PendingAction {
  operation: string;
  args: Record<string, unknown>;
  missing: string[];
  /** Collect values in the client instead of asking the extraction LLM. */
  form?: boolean;
}

/** Conversation history as sent to the server. */
export type WireMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; actions?: ActionCall[]; origin?: 'application'; data?: unknown }
  | { role: 'results'; results: ActionResult[] };

export interface ChatRequest {
  protocolVersion: 1;
  /** Set false to ask for unresolved parameters in chat instead of opening forms. Default true. */
  autoParameterForms?: boolean;
  /** `strict` (default) or `no-guard`; see `GuardMode`. */
  guard?: 'strict' | 'no-guard';
  messages: WireMessage[];
  operations: OperationMeta[];
  context: Record<string, unknown>;
  /** Scopes of the contexts that aren't global (see `ContextScope`). */
  contextScopes?: Record<string, ContextScope>;
  pending?: PendingAction | null;
}

export interface ChatResponse {
  protocolVersion: 1;
  intent: Intent;
  /** Text for the user. When `actions` is non-empty it is written as if they succeeded. */
  reply: string;
  actions: ActionCall[];
  pending: PendingAction | null;
  /** A single identified operation finishes locally, including its result. */
  local?: boolean;
  /** Safe usage metadata is available independently of debug payloads. */
  usage?: import('./usage').ChatUsage;
  /** Diagnostics: which operations the router shortlisted, model used, etc. */
  debug?: Record<string, unknown>;
}

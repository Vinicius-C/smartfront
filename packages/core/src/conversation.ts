import { redact, type FreeText, type GuardMode } from './freeText';
import { assertContextValue } from './contextValue';
import type { ActionCall } from './types';

export const CONVERSATION_CONTEXT = '$chat';
export interface AppendAnswerOptions {
  data?: unknown;
  /** Include application-authored content as data on subsequent requests. Default true. */
  includeInHistory?: boolean;
}
export interface ConversationChat {
  appendAnswer(content: string | FreeText, options?: AppendAnswerOptions): string;
  provideData(name: string, value: unknown): void;
  removeData(name: string): boolean;
}
export interface OperationExecutionContext {
  readonly operation: string;
  readonly callId: string;
  readonly signal: AbortSignal;
  readonly chat: ConversationChat;
}

export function prepareAnswer(content: string | FreeText, options: AppendAnswerOptions, guard: GuardMode) {
  if (options.includeInHistory !== undefined && typeof options.includeInHistory !== 'boolean') throw new Error('includeInHistory must be a boolean.');
  const raw = { text: content, ...(options.data !== undefined && { data: options.data }) };
  assertContextValue(raw);
  const safe = redact(raw, guard).value as { text: unknown; data?: unknown };
  if (typeof safe.text !== 'string' || !safe.text.trim()) throw new Error('An appended answer needs non-empty text.');
  if (JSON.stringify(safe).length > 100_000) throw new Error('Appended answer exceeds the size limit.');
  return { text: safe.text.trim(), ...(safe.data !== undefined && { data: safe.data }) };
}
export function validateDataName(name: string): void {
  if (typeof name !== 'string' || !/^[a-zA-Z][\w-]{0,99}$/.test(name) || ['constructor', 'prototype'].includes(name)) throw new Error('Invalid conversation data name.');
}
export function prepareConversationData(values: Record<string, unknown>, guard: GuardMode): Record<string, unknown> {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Conversation data must be a named record.');
  for (const name of Object.keys(values)) validateDataName(name);
  assertContextValue(values);
  return redact(values, guard).value as Record<string, unknown>;
}
export function mergeConversationData(context: Record<string, unknown>, data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  if (!Object.keys(data).length) return context;
  if (Object.hasOwn(context, CONVERSATION_CONTEXT)) throw new Error(`Context "${CONVERSATION_CONTEXT}" is reserved while conversation data is provided.`);
  const merged = { ...context, [CONVERSATION_CONTEXT]: data }; assertContextValue(merged); return merged;
}
/** A handler can publish only during its own execution, including after awaited work. */
export function createOperationContext(call: ActionCall, signal: AbortSignal, chat: ConversationChat) {
  let active = true;
  function assertActive() {
    signal.throwIfAborted();
    if (!active) throw new Error('Operation chat is no longer active.');
  }
  const context: OperationExecutionContext = Object.freeze({ operation: call.operation, callId: call.id, signal,
    chat: Object.freeze({
      appendAnswer: (content: string | FreeText, options?: AppendAnswerOptions) => { assertActive(); return chat.appendAnswer(content, options); },
      provideData: (name: string, value: unknown) => { assertActive(); chat.provideData(name, value); },
      removeData: (name: string) => { assertActive(); return chat.removeData(name); },
    }),
  });
  return { context, close: () => { active = false; } };
}

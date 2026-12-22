import { z } from 'zod';
export const PROTOCOL_VERSION = 1 as const;
const args = z.record(z.string(), z.unknown());
const call = z.object({ id: z.string().min(1), operation: z.string().min(1), args });
const inputType = z.enum(['text', 'textarea', 'number', 'select', 'checkbox', 'date', 'datetime-local', 'email', 'url', 'tel']);
export const parameterInputSchema = z.union([inputType, z.object({ type: inputType, label: z.string().optional(), placeholder: z.string().optional() })]);
const param = z.object({
  name: z.string().min(1), type: z.enum(['string', 'free-text', 'number', 'integer', 'boolean', 'string[]', 'number[]']),
  description: z.string(), required: z.boolean(), enum: z.array(z.union([z.string(), z.number()])).optional(),
  default: z.unknown().optional(), source: z.string().optional(),
  input: parameterInputSchema.optional(),
});
export const operationMetaSchema = z.object({
  name: z.string().min(1), description: z.string(), params: z.array(param).max(100), examples: z.array(z.string()),
  confirm: z.boolean(), groups: z.array(z.string()).optional(),
  danger: z.object({ word: z.string().trim().min(1), wait: z.number().finite().nonnegative() }).optional(),
});
const result = call.extend({ ok: z.boolean(), result: z.unknown().optional(), error: z.string().optional(), cancelled: z.boolean().optional(), skipped: z.boolean().optional() });
const message = z.discriminatedUnion('role', [
  z.object({ role: z.literal('user'), content: z.string().max(100_000) }),
  z.object({ role: z.literal('assistant'), content: z.string().max(100_000), actions: z.array(call).max(5).optional(), origin: z.literal('application').optional(), data: z.unknown().optional() }),
  z.object({ role: z.literal('results'), results: z.array(result).max(5) }),
]);
const pending = z.object({ operation: z.string(), args, missing: z.array(z.string()), form: z.boolean().optional() });
export const contextScopeSchema = z.object({ operations: z.array(z.string()).optional(), groups: z.array(z.string()).optional() });
export const chatRequestSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION), guard: z.enum(['strict', 'no-guard']).optional(),
  autoParameterForms: z.boolean().optional(),
  messages: z.array(message).min(1).max(100), operations: z.array(operationMetaSchema).max(500), context: args,
  contextScopes: z.record(z.string(), contextScopeSchema).optional(), pending: pending.nullable().optional(),
});
export const chatResponseSchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION), intent: z.enum(['action', 'question', 'chitchat']),
  reply: z.string(), actions: z.array(call).max(5), pending: pending.nullable(), local: z.boolean().optional(), debug: args.optional(),
  usage: z.object({
    llmCalls: z.number().int().nonnegative(), inputTokens: z.number().int().nonnegative().optional(), outputTokens: z.number().int().nonnegative().optional(),
    cost: z.number().finite().nonnegative().optional(), routerCost: z.number().finite().nonnegative().optional(),
    context: z.object({ sent: z.array(z.string()), omitted: z.array(z.string()), truncated: z.boolean() }),
  }).optional(),
});
export interface ProtocolError { error: { code: string; message: string; requestId?: string } }

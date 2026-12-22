import { z } from 'zod';
const operation = z.object({ operation: z.string(), args: z.unknown().optional() });
const response = z.object({
  intent: z.enum(['action', 'question', 'chitchat']).optional(), reply: z.string().optional(),
  actions: z.array(operation).default([]), missing: operation.extend({ params: z.array(z.string()).optional() }).nullable().optional(),
});
export function parseModelResponse(value: unknown) {
  const result = response.safeParse(value);
  return result.success ? result.data : null;
}

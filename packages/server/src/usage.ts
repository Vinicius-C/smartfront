import type { ChatUsage } from '@smartfront/core';
import type { ChatRun } from './pipeline';

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function nonnegative(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}
function total(usages: Record<string, unknown>[], field: string): number | undefined {
  const values = usages.map((usage) => field === 'cost' || Number.isInteger(usage[field]) ? nonnegative(usage[field]) : undefined);
  return values.every((value) => value !== undefined) ? values.reduce<number>((sum, value) => sum + value!, 0) : undefined;
}
/** Includes every extraction attempt; missing provider accounting stays unknown. */
export function chatUsage(run: ChatRun, maxContextChars: number): ChatUsage {
  const usages = run.llmCalls.map((call) => record(record(call.response).usage));
  const router = run.routed.meta;
  const routerUsages = router?.params ? [record(router), record(router.params)] : [record(router)];
  return {
    llmCalls: run.llmCalls.length, inputTokens: total(usages, 'prompt_tokens'), outputTokens: total(usages, 'completion_tokens'),
    cost: total(usages, 'cost'), routerCost: total(routerUsages, 'cost'),
    context: {
      sent: run.llmCalls.length ? run.contexts.sent : [],
      omitted: run.llmCalls.length ? run.contexts.omitted : Object.keys(run.req.context),
      truncated: run.llmCalls.length > 0 && JSON.stringify(run.contexts.context).length > maxContextChars,
    },
  };
}

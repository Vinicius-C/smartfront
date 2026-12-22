import type { ChatRequest } from './types';

export type ChatActivity = 'preparing' | 'waiting' | 'executing' | 'confirming' | null;
export interface ContextEstimate {
  estimatedTokens: number;
  contextTokens: number;
  historyTokens: number;
  operationTokens: number;
  messageCount: number;
  contexts: { name: string; estimatedTokens: number }[];
  large: boolean;
}
export interface ChatUsage {
  llmCalls: number;
  inputTokens?: number;
  outputTokens?: number;
  /** Provider-reported charges; OpenRouter reports these in credits. */
  cost?: number;
  routerCost?: number;
  context: { sent: string[]; omitted: string[]; truncated: boolean };
}

/** A heuristic for serialized data, not a model tokenizer or a price quote. */
export function estimateTokens(value: unknown): number {
  return Math.ceil(new TextEncoder().encode(JSON.stringify(value) ?? '').length / 4);
}
export function estimateContext(request: ChatRequest, warningTokens = 8_000): ContextEstimate {
  const estimatedTokens = estimateTokens(request);
  return {
    estimatedTokens, contextTokens: estimateTokens(request.context),
    historyTokens: estimateTokens(request.messages), operationTokens: estimateTokens(request.operations),
    messageCount: request.messages.length,
    contexts: Object.entries(request.context).map(([name, value]) => ({ name, estimatedTokens: estimateTokens(value) })),
    large: estimatedTokens >= warningTokens,
  };
}
export const LARGE_CONTEXT_NOTICE = 'Large context can increase model costs. Start a new chat to clear conversation history; app data stays available.';
export const CONTEXT_ESTIMATE_NOTICE = 'Approximate size of app data, conversation and available operations. Actual tokens and charges depend on the model and the data it uses.';
export function contextSelection(rounds: readonly ChatUsage[]): string {
  const last = rounds.at(-1);
  if (!last) return '';
  return `App data sent to language model: ${last.context.sent.join(', ') || 'none'}. Omitted: ${last.context.omitted.join(', ') || 'none'}.`;
}
export function activityLabel(activity: ChatActivity): string {
  switch (activity) {
    case 'preparing': return 'Preparing context';
    case 'waiting': return 'Waiting for response';
    case 'executing': return 'Running operation';
    case 'confirming': return 'Waiting for your confirmation';
    default: return '';
  }
}
export function contextSummary(estimate: ContextEstimate | null): string {
  return estimate ? `Context estimate: ~${estimate.estimatedTokens.toLocaleString('en-US')} tokens` : 'Context estimate unavailable';
}
export function contextDetails(estimate: ContextEstimate): string {
  return `App data ~${estimate.contextTokens.toLocaleString('en-US')} · History ~${estimate.historyTokens.toLocaleString('en-US')} (${estimate.messageCount} messages) · Operations ~${estimate.operationTokens.toLocaleString('en-US')} tokens`;
}
export function usageSummary(rounds: readonly ChatUsage[]): string {
  if (!rounds.length) return '';
  const calls = rounds.reduce((sum, round) => sum + round.llmCalls, 0);
  const tokens = reportedTotal(rounds, 'inputTokens');
  const output = reportedTotal(rounds, 'outputTokens');
  const cost = reportedTotal(rounds, 'cost');
  const routerCost = reportedTotal(rounds, 'routerCost');
  const parts = [calls ? `${calls} model call${calls === 1 ? '' : 's'}` : 'No language-model call'];
  if (tokens !== undefined && output !== undefined && calls) parts.push(`${tokens} input / ${output} output tokens`);
  parts.push(cost === undefined ? 'Model cost unavailable' : `Model cost ${formatCost(cost)} credits`);
  parts.push(routerCost === undefined ? 'Router cost unavailable' : `Router cost ${formatCost(routerCost)} credits`);
  return `Last turn: ${parts.join(' · ')}`;
}
function formatCost(cost: number): string { return cost > 0 && cost < 0.000001 ? cost.toExponential(2) : cost.toFixed(6); }
function reportedTotal(rounds: readonly ChatUsage[], key: 'inputTokens' | 'outputTokens' | 'cost' | 'routerCost'): number | undefined {
  return rounds.every((round) => round[key] !== undefined) ? rounds.reduce((sum, round) => sum + round[key]!, 0) : undefined;
}

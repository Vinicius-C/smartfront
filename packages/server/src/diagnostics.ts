import type { ChatResponse } from '@smartfront/core';
import type { ChatRun } from './pipeline';
import type { LlmOptions } from './llm';

export function withDiagnostics(response: ChatResponse, run: ChatRun, llm: LlmOptions): ChatResponse {
  const ranked = Object.entries(run.routed.scores ?? {}).sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 3);
  const llmMs = run.llmCalls.length ? Date.now() - run.llmStart : 0;
  const debug = { totalMs: Date.now() - run.routeStart, guard: run.guard,
    router: { by: run.routed.by, ms: run.routeMs, intent: run.routed.intent, confidence: run.routed.confidence, top, scores: ranked, direct: run.routed.direct, ...run.routed.meta },
    shortlisted: run.shortlisted.map((operation) => operation.name), contexts: { sent: run.contexts.sent, omitted: run.contexts.omitted, all: run.questionGetsAll },
    others: run.others.map((operation) => operation.name),
    llm: run.llmCalls.length ? { model: llm.model, ms: llmMs, usage: run.usage, calls: run.llmCalls } : null, response: { ...response } };
  const path = run.llmCalls.length ? `llm ${llmMs}ms` : `direct (${run.routed.direct?.reason ?? 'no llm'})`;
  console.log(`[smartfront] router=${run.routed.by} ${run.routeMs}ms [${top.map(([key, probability]) => `${key}:${probability.toFixed(2)}`).join(' ')}] -> ${path}: ${response.intent}`);
  return { ...response, debug };
}

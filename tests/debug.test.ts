import { expect, it } from 'vitest';
import { buildDebugRound, formatDebugValue } from '../packages/ui/src';
import { debugRounds } from './diagnostics';
it('normalizes routing, history, retries, reasoning, usage and full model exchanges', () => {
  const view = buildDebugRound(debugRounds[0]); expect(view.routerLabel).toContain('findTasks 0.93'); expect(view.llmLabel).toContain('2 attempt(s)');
  expect(view.panels.router.scores[1].name).toBe('question'); expect(view.panels.router.sections[0].text).toContain('privateView');
  const sections = view.panels.llm.sections; expect(sections.some((item) => item.title.includes('reasoning') && item.text.includes('Find the task first'))).toBe(true);
  expect(sections.some((item) => item.title.includes('retry') && item.text.includes('Validation failed'))).toBe(true);
  expect(sections.some((item) => item.title.includes('messages sent') && item.text.includes('SYSTEM schema'))).toBe(true);
  expect(sections.some((item) => item.title.includes('raw response') && item.text.includes('test-provider'))).toBe(true);
});
it('shows direct Jev execution, both router calls and final browser response', () => {
  const view = buildDebugRound(debugRounds[1]); expect(view.llmLabel).toBe('No LLM call'); expect(view.panels.llm.notice).toContain('handled locally');
  expect(view.panels.router.sections.map((item) => item.title)).toContain('Jev parameter request'); expect(view.panels.response.sections[0].text).toContain('moveTask');
});
it('handles absent or malformed optional diagnostics without rendering errors', () => {
  const view = buildDebugRound({ router: { scores: [null, ['bad', 'not a number']] }, llm: { calls: [] } }); expect(view.panels.router.scores).toEqual([]);
  expect(formatDebugValue(undefined)).toBe('(not provided)'); const cycle: Record<string, unknown> = {}; cycle.self = cycle;
  expect(formatDebugValue(cycle)).toContain('unable to serialize'); expect(formatDebugValue('plain answer')).toBe('plain answer');
});

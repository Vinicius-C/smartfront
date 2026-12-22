// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmartClient, activityLabel, contextDetails, contextSelection, contextSummary, estimateContext, estimateTokens, freeText, normalizeOperation, usageSummary, type ChatUsage } from '../packages/core/src';
import { createSmartfront } from '../packages/server/src';
import { answer, action, request, until } from './helpers';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const usage = (overrides: Partial<ChatUsage> = {}): ChatUsage => ({
  llmCalls: 1, inputTokens: 100, outputTokens: 10, cost: 0.001, routerCost: 0.0001,
  context: { sent: ['catalog'], omitted: ['other'], truncated: false }, ...overrides,
});
describe('context estimates and activity', () => {
  it('previews live redacted data, draft/history/schema sizes without a request or conversation mutation', async () => {
    const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/', transport, historyLimit: 2, contextWarningTokens: 100 });
    let count = 1;
    client.registerContext('catalog', () => ({ note: freeText('private'.repeat(1000)), count }));
    client.previewContext('hello'); const first = client.getState().contextEstimate!;
    expect(first.contextTokens).toBeLessThan(100); expect(first.messageCount).toBe(1); expect(client.getState().items).toEqual([]); expect(transport).not.toHaveBeenCalled();
    client.setGuard('no-guard'); client.previewContext('hello'); expect(client.getState().contextEstimate!.large).toBe(true);
    client.setGuard('strict'); count = 123456; client.previewContext('hello'); expect(client.getState().contextEstimate!.contextTokens).toBeGreaterThan(first.contextTokens);
    await client.send('first'); client.previewContext('next'); expect(client.getState().contextEstimate!.messageCount).toBe(2);
    client.reset(); client.previewContext(); expect(client.getState().contextEstimate!.messageCount).toBe(0); expect(client.getState().contextEstimate!.contexts[0].name).toBe('catalog'); client.destroy();
  });
  it('debounces preview edits, follows registration cleanup and reports invalid getters locally', () => {
    vi.useFakeTimers(); const client = new SmartClient({ endpoint: '/' }); const off = client.observeContextPreview();
    const remove = client.registerContext('catalog', () => 'x'.repeat(100));
    client.scheduleContextPreview('first'); client.scheduleContextPreview('latest'); vi.advanceTimersByTime(200);
    expect(client.getState().contextEstimate!.messageCount).toBe(1); expect(client.getState().contextEstimate!.contexts).toHaveLength(1);
    remove(); vi.advanceTimersByTime(200); expect(client.getState().contextEstimate!.contexts).toEqual([]);
    client.registerContext('broken', () => { throw new Error('Getter failed'); }); vi.advanceTimersByTime(200);
    expect(client.getState().contextError).toBe('Getter failed'); expect(client.getState().contextEstimate).toBeNull();
    off(); client.destroy(); client.previewContext(); client.scheduleContextPreview(); expect(vi.getTimerCount()).toBe(0);
  });
  it('tracks waiting, confirmation, execution and cancellation without accepting stale usage', async () => {
    let resolve!: (value: ReturnType<typeof answer>) => void;
    const client = new SmartClient({ endpoint: '/', transport: () => new Promise((done) => { resolve = done; }) });
    const pending = client.send('hello'); expect(client.getState().activity).toBe('waiting');
    client.previewContext('ignored'); client.cancel(); resolve({ ...answer(), usage: usage() }); await pending;
    expect(client.getState()).toMatchObject({ busy: false, activity: null, usage: [] }); client.destroy();
    const executing: string[] = [];
    const confirmed = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('save')]), local: true, usage: usage({ llmCalls: 0 }) }) });
    confirmed.registerOperation('save', () => { executing.push(confirmed.getState().activity!); }, { description: 'Save', confirm: true });
    const turn = confirmed.send('save'); await until(() => confirmed.getState().activity === 'confirming');
    confirmed.confirm(confirmed.getState().items.at(-1)!.id, true); await turn;
    expect(executing).toEqual(['executing']); expect(confirmed.getState().activity).toBeNull(); expect(confirmed.getState().usage).toHaveLength(1); confirmed.destroy();
  });
  it('clears activity after a bad context prevents sending', async () => {
    const transport = vi.fn(); const client = new SmartClient({ endpoint: '/', transport });
    client.registerContext('invalid', () => ({ value: Infinity })); await client.send('hello');
    expect(client.getState().activity).toBeNull(); expect(client.getState().busy).toBe(false); expect(transport).not.toHaveBeenCalled(); client.destroy();
  });
  it('labels estimates separately from reported totals and never treats missing prices as free', () => {
    const estimate = estimateContext(request(), 1);
    expect(estimate.large).toBe(true); expect(estimateTokens('日本語')).toBeGreaterThan(1);
    expect(contextSummary(null)).toContain('unavailable'); expect(contextSummary(estimate)).toContain('~'); expect(contextDetails(estimate)).toContain('History');
    expect(contextSelection([])).toBe(''); expect(contextSelection([usage()])).toContain('catalog');
    expect(contextSelection([usage({ context: { sent: [], omitted: [], truncated: false } })])).toContain('none');
    expect(usageSummary([])).toBe(''); expect(usageSummary([usage(), usage()])).toContain('200 input / 20 output');
    expect(usageSummary([usage({ cost: 0.000000001 })])).toContain('Model cost 1.00e-9 credits');
    expect(usageSummary([usage(), usage({ cost: undefined, routerCost: undefined, inputTokens: undefined })])).toContain('Model cost unavailable');
    expect(usageSummary([usage({ llmCalls: 0, cost: 0, routerCost: undefined })])).toContain('No language-model call');
    expect([null, 'preparing', 'waiting', 'executing', 'confirming'].map((phase) => activityLabel(phase as Parameters<typeof activityLabel>[0])))
      .toEqual(['', 'Preparing context', 'Waiting for response', 'Running operation', 'Waiting for your confirmation']);
  });
});

describe('provider accounting without debug payloads', () => {
  it('includes all retry tokens/costs, selected context and truncation in normal responses', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'invalid json' } }], usage: { prompt_tokens: 100, completion_tokens: 10, cost: 0.001 } }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{"reply":"Hello"}' } }], usage: { prompt_tokens: 120, completion_tokens: 15, cost: 0.002 } }));
    vi.stubGlobal('fetch', fetch);
    const server = createSmartfront({ apiKey: 'test', route: 'all', maxContextChars: 10 });
    const response = await server.chat({ ...request(), context: { catalog: 'x'.repeat(100), other: 2 }, contextScopes: { other: { operations: ['unrelated'] } } });
    expect(response.debug).toBeUndefined(); expect(response.usage).toMatchObject({ llmCalls: 2, inputTokens: 220, outputTokens: 25, cost: 0.003,
      context: { sent: ['catalog'], omitted: ['other'], truncated: true } });
    expect(JSON.stringify(response.usage)).not.toContain('x'.repeat(100));
  });
  it('keeps absent/malformed accounting unknown and includes both router decisions on a local route', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ choices: [{ message: { content: '{"reply":"Hello"}' } }], usage: { prompt_tokens: 0.5, completion_tokens: -1, cost: 'bad' } })));
    expect((await createSmartfront({ apiKey: 'test', route: 'all' }).chat(request())).usage).toMatchObject({ inputTokens: undefined, outputTokens: undefined, cost: undefined });
    const server = createSmartfront({ apiKey: 'test', route: ({ operations }) => ({ operations, by: 'custom', intent: 'action', confidence: 1,
      direct: { operation: 'save', complete: true, args: {} }, meta: { cost: 0.001, params: { cost: 0.002 } } }) });
    const direct = await server.chat({ ...request(), operations: [normalizeOperation('save', { description: 'Save' })], context: { catalog: { count: 1 } } });
    expect(direct.usage).toMatchObject({ llmCalls: 0, cost: 0, routerCost: 0.003, context: { sent: [], omitted: ['catalog'], truncated: false } });
  });
});

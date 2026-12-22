// @vitest-environment jsdom
import { afterEach, expect, expectTypeOf, it, vi } from 'vitest';
import { SmartClient, createChatController, defineSmartModule, freeText, HIDDEN_TEXT, type ChatEvent, type ChatRequest, type OperationExecutionContext } from '../packages/core/src';
import { createSmartfront } from '../packages/server/src';
import { toLlmMessages } from '../packages/server/src/prompt';
import { action, answer, until } from './helpers';

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });
it('appends answers and selected data locally, with explicit history visibility and typed events', async () => {
  const requests: ChatRequest[] = [];
  const transport = vi.fn(async (body: ChatRequest) => { requests.push(body); return answer(); });
  const client = new SmartClient({ endpoint: '/', transport }); const chat = createChatController(client); const events: ChatEvent[] = [];
  const off = chat.subscribeEvents((event) => events.push(event)); const source = { id: 'I-1', note: freeText('private text'), count: 2 };
  chat.provideData('selection', source); source.count = 9;
  const id = chat.appendAnswer('Selected item', { data: { id: 'I-1', note: freeText('private text') } });
  chat.appendAnswer('Local notice', { includeInHistory: false, data: { visible: true } });
  expect(transport).not.toHaveBeenCalled(); expect(client.getState().conversationData).toEqual({ selection: { id: 'I-1', note: HIDDEN_TEXT, count: 2 } });
  expect(client.getState().items.find((item) => item.id === id)).toMatchObject({ kind: 'assistant', origin: 'application', text: 'Selected item', data: { id: 'I-1', note: HIDDEN_TEXT } });
  expect(events.some((event) => event.type === 'data')).toBe(true); expect(events.some((event) => event.type === 'message' && event.item.id === id)).toBe(true);
  chat.previewContext('Explain this'); expect(client.getState().contextEstimate!.contexts.map((entry) => entry.name)).toContain('$chat');
  await chat.send('Explain this'); expect(requests[0].context.$chat).toEqual(client.getState().conversationData);
  expect(requests[0].messages).toContainEqual({ role: 'assistant', origin: 'application', content: 'Selected item', data: { id: 'I-1', note: HIDDEN_TEXT } });
  expect(JSON.stringify(requests[0])).not.toContain('Local notice'); expect(JSON.stringify(requests[0])).not.toContain('private text');
  const history = toLlmMessages(requests[0].messages); expect(history[0].role).toBe('user'); expect(history[0].content).toContain('<application-data>');
  expect(history[0].content).toContain('Selected item'); expect(history[0].content).toContain('Explain this');
  expect(chat.removeData('selection')).toBe(true); expect(chat.removeData('selection')).toBe(false);
  off(); chat.reset(); expect(client.getState().conversationData).toEqual({}); client.destroy();
});
it('supplies a typed execution chat to actions and forwards its output to a later request', async () => {
  const requests: ChatRequest[] = []; let captured: OperationExecutionContext | undefined;
  const module = defineSmartModule({ name: 'catalog', actions: { inspect: { description: 'Inspect selected data', params: {},
    execute: async (_args, calledBySmartFront = false, execution) => {
      expect(calledBySmartFront).toBe(true); expectTypeOf(execution).toEqualTypeOf<OperationExecutionContext | undefined>(); captured = execution;
      expect(execution?.operation).toBe('inspect'); expect(execution?.callId).toBe('a1');
      await Promise.resolve(); execution?.chat.provideData('temporary', 1); expect(execution?.chat.removeData('temporary')).toBe(true);
      execution?.chat.provideData('inspection', { count: 4 }); execution?.chat.appendAnswer('Found four items', { data: { count: 4 } });
      return { count: 4 };
    },
  } } });
  const client = new SmartClient({ endpoint: '/', modules: [module], transport: async (body) => {
    requests.push(body); return requests.length === 1 ? answer([action('inspect')]) : answer([], 'The count is four');
  } });
  let blockedAtCompletion = false;
  const off = createChatController(client).subscribeEvents((event) => {
    if (event.type === 'action' && event.item.status === 'done') {
      try { captured!.chat.appendAnswer('Already finished'); } catch { blockedAtCompletion = true; }
    }
  });
  await client.send('Inspect selection'); expect(requests).toHaveLength(2); expect(requests[1].context.$chat).toEqual({ inspection: { count: 4 } });
  expect(blockedAtCompletion).toBe(true);
  expect(requests[1].messages).toContainEqual(expect.objectContaining({ origin: 'application', content: 'Found four items' }));
  expect(() => captured!.chat.appendAnswer('Too late')).toThrow('no longer active');
  expect(() => captured!.chat.provideData('late', 1)).toThrow('no longer active'); expect(() => captured!.chat.removeData('inspection')).toThrow('no longer active'); off(); client.destroy();
});
it('uses the same chat API for local forms, without another request or an extraction model', async () => {
  const transport = vi.fn(async () => ({ ...answer(), local: true, pending: { operation: 'create', args: {}, missing: ['title'], form: true } }));
  const client = new SmartClient({ endpoint: '/', transport });
  client.registerOperation('create', ({ title }, _from, execution) => {
    execution?.chat.appendAnswer(`Created ${title}`, { includeInHistory: false }); execution?.chat.provideData('created', { id: 'I-1' });
  }, { description: 'Create', params: { title: { type: 'free-text' } } });
  await client.send('create'); expect(await client.submitParameters(client.getState().parameterForm!.id, { title: 'My item' })).toBe(true);
  expect(transport).toHaveBeenCalledTimes(1); expect(client.getState().items).toContainEqual(expect.objectContaining({ text: 'Created My item', origin: 'application' })); client.destroy();
});
it('revokes action chat after cancellation, reset and failure', async () => {
  let captured!: OperationExecutionContext; let finish!: () => void;
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('work')]), local: true }) });
  client.registerOperation('work', async (_args, _from, execution) => {
    captured = execution!; await new Promise<void>((resolve) => { finish = resolve; });
  }, { description: 'Work' });
  const turn = client.send('work'); await until(() => !!captured); client.reset(); expect(captured.signal.aborted).toBe(true);
  expect(() => captured.chat.appendAnswer('Late answer')).toThrow(); expect(() => captured.chat.provideData('late', 1)).toThrow();
  finish(); await turn; expect(client.getState().items).toEqual([]); expect(client.getState().conversationData).toEqual({}); client.destroy();
  const failing = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('fail')]), local: true }) });
  failing.registerOperation('fail', (_args, _from, execution) => { captured = execution!; throw new Error('Failed'); }, { description: 'Fail' });
  await failing.send('fail'); expect(() => captured.chat.appendAnswer('Late answer')).toThrow('no longer active'); failing.destroy();
});
it('does not treat application messages/data as user free-text provenance or replace live source restrictions', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('create', { title: 'application words' })]), local: true }) });
  client.registerOperation('create', run, { description: 'Create', params: { title: { type: 'free-text' } } });
  client.appendAnswer('application words'); client.provideData('selection', { title: 'application words' }); await client.send('create');
  expect(run).not.toHaveBeenCalled(); expect(client.getState().items).toContainEqual(expect.objectContaining({ status: 'error', error: expect.stringContaining("user's own words") })); client.destroy();
  const sourceClient = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('select', { id: 'fake' })]), local: true }) });
  sourceClient.registerContext('catalog', () => ({ items: [{ id: 'real' }] }));
  sourceClient.registerOperation('select', run, { description: 'Select', params: { id: { source: 'catalog.items.id' } } });
  sourceClient.provideData('catalog', { items: [{ id: 'fake' }] }); await sourceClient.send('select'); expect(run).not.toHaveBeenCalled(); sourceClient.destroy();
});
it('preserves origin/data across the server protocol and rejects application text as server-side provenance', async () => {
  const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ choices: [{ message: { content: '{"actions":[{"operation":"create","args":{"title":"application words"}}]}' } }] })); vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test', route: 'all' });
  const client = new SmartClient({ endpoint: '/', transport: (body, signal) => server.chat(body, signal) });
  const run = vi.fn(); client.registerOperation('create', run, { description: 'Create', params: { title: { type: 'free-text' } } });
  client.appendAnswer('application words', { data: { count: 3 } }); await client.send('create');
  expect(run).not.toHaveBeenCalled(); const sent = JSON.parse(fetch.mock.calls[0][1]!.body as string) as { messages: { content: string }[] };
  expect(sent.messages[0].content).toContain('<application-data>'); expect(sent.messages[1].content).toContain('"count":3');
  expect(fetch).toHaveBeenCalledTimes(2); client.destroy();
});
it('persists redacted answers and conversation data and clears them on reset or guard changes', async () => {
  const options = { endpoint: '/', persist: 'local' as const, transport: async () => answer() };
  const client = new SmartClient(options); client.provideData('selection', { id: 'I-1', note: freeText('hidden note') });
  client.appendAnswer('Selected', { data: { date: new Date('2026-01-01'), note: freeText('hidden note') } }); client.destroy();
  expect(localStorage.getItem('smartfront:/')).not.toContain('hidden note');
  const restored = new SmartClient(options); expect(restored.getState().conversationData).toEqual({ selection: { id: 'I-1', note: HIDDEN_TEXT } });
  expect(restored.getState().items[0]).toMatchObject({ origin: 'application', data: { date: '2026-01-01T00:00:00.000Z', note: HIDDEN_TEXT } });
  restored.setGuard('no-guard'); expect(restored.getState().conversationData).toEqual({});
  restored.provideData('selection', { note: freeText('visible note') }); restored.appendAnswer(freeText('visible answer')!);
  expect(restored.getState().conversationData.selection).toEqual({ note: 'visible note' }); expect(restored.getState().items[0]).toMatchObject({ text: 'visible answer' });
  restored.reset(); expect(restored.getState().conversationData).toEqual({}); restored.destroy();
});
it('validates data/answers atomically and prevents reserved context collisions', async () => {
  const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/', transport });
  expect(() => client.appendAnswer(' ')).toThrow(); expect(() => client.appendAnswer(2 as unknown as string)).toThrow();
  expect(() => client.appendAnswer('x', { includeInHistory: 'yes' as unknown as boolean })).toThrow();
  expect(() => client.appendAnswer('x'.repeat(100_001))).toThrow('size limit');
  const cyclic: { self?: unknown } = {}; cyclic.self = cyclic;
  for (const value of [cyclic, new Map(), { value: Infinity }, { get secret() { throw new Error('Must not invoke'); } }]) expect(() => client.provideData('selection', value)).toThrow();
  for (const name of ['__proto__', 'constructor', 'prototype', '', 'invalid.name', undefined as unknown as string]) expect(() => client.provideData(name, 1)).toThrow();
  expect(() => client.provideData('missing', undefined)).toThrow(); expect(client.getState().conversationData).toEqual({}); expect(client.getState().items).toEqual([]);
  const off = client.registerContext('$chat', () => ({})); expect(() => client.provideData('selection', 1)).toThrow('reserved'); off();
  client.provideData('selection', 1); const remove = client.registerContext('$chat', () => ({})); await client.send('hello'); expect(transport).not.toHaveBeenCalled();
  remove(); client.destroy(); expect(() => client.appendAnswer('late')).toThrow('destroyed'); expect(() => client.provideData('late', 1)).toThrow('destroyed'); expect(() => client.removeData('selection')).toThrow('destroyed');
});
it('restores older chats without data, rejects malformed stored data and isolates clients', () => {
  const options = { endpoint: '/', persist: 'local' as const };
  const saved = { v: 1, guard: 'strict', items: [], wire: [], pending: null };
  localStorage.setItem('smartfront:/', JSON.stringify(saved));
  const older = new SmartClient(options); expect(older.getState().conversationData).toEqual({}); older.destroy();
  localStorage.setItem('smartfront:/', JSON.stringify({ ...saved, conversationData: [] }));
  const invalid = new SmartClient(options); expect(invalid.getState().conversationData).toEqual({}); invalid.destroy();
  const first = new SmartClient({ endpoint: '/' }); const second = new SmartClient({ endpoint: '/' });
  first.provideData('selection', { id: 'I-1' }); first.appendAnswer('Only in first');
  expect(second.getState().conversationData).toEqual({}); expect(second.getState().items).toEqual([]); first.destroy(); second.destroy();
});
it('preserves literal prototype-named fields in supplied JSON without changing object prototypes', async () => {
  const payload: unknown = JSON.parse('{"__proto__":{"value":"kept"},"note":"ordinary data"}');
  const requests: ChatRequest[] = [];
  const client = new SmartClient({ endpoint: '/', transport: async (body) => { requests.push(body); return answer(); } });
  client.provideData('selection', payload); client.appendAnswer('JSON data', { data: payload }); await client.send('explain');
  const selected = client.getState().conversationData.selection as Record<string, unknown>;
  expect(Object.getPrototypeOf(selected)).toBe(Object.prototype); expect(Object.hasOwn(selected, '__proto__')).toBe(true);
  expect(JSON.stringify(requests[0])).toContain('"__proto__":{"value":"kept"}'); client.destroy();
});

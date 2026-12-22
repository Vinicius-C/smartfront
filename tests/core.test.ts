// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmartClient, SmartRegistry, normalizeOperation, defineOperation, parseOperationComments, validateArgs, freeText, redact, HIDDEN_TEXT, chatRequestSchema } from '../packages/core/src';
import { answer, action, until } from './helpers';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });
const options = { description: 'Move task', params: { taskId: { type: 'string' as const, source: 'board.tasks.id' }, column: { enum: ['todo', 'doing', 'done'] } } };
const meta = normalizeOperation('move', options);

describe('metadata and validation', () => {
  it('normalizes explicit metadata and comment metadata identically', () => {
    const parsed = parseOperationComments('/**\n * @operation move\n * @description Move task\n * @param {string} taskId\n * @source taskId board.tasks.id\n * @param {"todo"|"doing"|"done"} column\n */')[0];
    expect(normalizeOperation('move', { meta: parsed })).toEqual(meta);
  });
  it('infers parameters on defined operations', () => {
    const defined = defineOperation({ name: 'add', description: 'Add', params: { count: { type: 'number' }, title: { type: 'free-text', required: false } }, execute: ({ count, title }) => count + (title?.length ?? 0) });
    expect(defined.execute({ count: 2 })).toBe(2);
  });
  it('requires metadata and validates danger configuration', () => {
    expect(() => normalizeOperation('x', {})).toThrow('description');
    expect(() => normalizeOperation('x', { description: 'x', danger: { word: '', wait: -1 } })).toThrow();
    expect(normalizeOperation('x', { description: 'x', danger: { word: 'delete', wait: 0 } }).confirm).toBe(true);
  });
  it.each(['bad', 42])('rejects invalid enums (%s)', (column) => expect(validateArgs(meta, { taskId: 'T-1', column }).errors).toHaveLength(1));
  it('rejects missing IDs and missing source contexts', () => {
    expect(validateArgs(meta, { taskId: 'T-8', column: 'done' }, { context: { board: { tasks: [{ id: 'T-1' }] } } }).errors).toHaveLength(1);
    expect(validateArgs(meta, { taskId: 'T-1', column: 'done' }, { context: {} }).errors).toHaveLength(1);
  });
  it('checks defaults against source lists instead of trusting them', () => {
    const schema = normalizeOperation('default', { description: 'default', params: { taskId: { default: 'bad', source: 'board.tasks.id' } } });
    expect(validateArgs(schema, {}, { context: { board: { tasks: [] } } }).errors).toHaveLength(1);
  });
  it('validates numeric, boolean, array and required parameters', () => {
    const schema = normalizeOperation('types', { description: 'types', params: { n: { type: 'integer' }, flag: { type: 'boolean' }, list: { type: 'number[]' }, tags: { type: 'string[]', required: false } } });
    expect(validateArgs(schema, { n: '2', flag: 'yes', list: '1,2', tags: ['a'] }).args).toEqual({ n: 2, flag: true, list: [1, 2], tags: ['a'] });
    expect(validateArgs(schema, { n: 1.5, flag: 'maybe', list: ['x'] }).errors).toHaveLength(3);
    expect(validateArgs(schema, {}).missing).toHaveLength(3);
  });
  it('rejects invented free text and accepts only user provenance', () => {
    const schema = normalizeOperation('text', { description: 'text', params: { text: { type: 'free-text' } } });
    expect(validateArgs(schema, { text: 'secret from another task' }, { userText: 'buy milk' }).errors).toHaveLength(1);
    expect(validateArgs(schema, { text: 'MILK' }, { userText: 'buy milk' }).errors).toHaveLength(0);
    expect(validateArgs(schema, { text: '!!!' }, { userText: 'buy milk' }).errors).toHaveLength(1);
  });
  it('redacts cycles, free text, dates and functions safely', () => {
    const object: Record<string, unknown> = { title: freeText('secret'), tags: freeText(['a', '', null]), date: new Date('2026-01-01'), fn: () => {} }; object.self = object;
    expect(redact(object).value).toEqual({ title: HIDDEN_TEXT, tags: [HIDDEN_TEXT], date: '2026-01-01T00:00:00.000Z' });
    expect(redact(freeText('secret'), 'no-guard').value).toBe('secret');
    expect(JSON.stringify(freeText('secret'))).toBe(JSON.stringify(HIDDEN_TEXT));
  });
  it('rejects malformed nested wire requests and protocol versions', () => {
    expect(chatRequestSchema.safeParse({ protocolVersion: 2, messages: [null], operations: [meta], context: {} }).success).toBe(false);
  });
});

describe('registry ownership', () => {
  it('isolates clients and cleans up registrations', () => {
    const first = new SmartClient({ endpoint: '/chat' }); const second = new SmartClient({ endpoint: '/chat' });
    const off = first.registerOperation('move', () => {}, options); expect(second.registry.getAvailableOperations()).toEqual([]);
    off(); expect(first.registry.getAvailableOperations()).toEqual([]); first.destroy(); second.destroy();
  });
  it('rejects duplicate registrations and old cleanup cannot remove a later registration', () => {
    const registry = new SmartRegistry(); const old = registry.registerOperation('move', () => {}, options);
    expect(() => registry.registerOperation('move', () => {}, options)).toThrow('Duplicate operation');
    old(); registry.registerOperation('move', () => {}, options); old(); expect(registry.getAvailableOperations()).toHaveLength(1);
    const oldContext = registry.registerContext('board', () => 1);
    expect(() => registry.registerContext('board', () => 2)).toThrow('Duplicate context');
    oldContext(); const off = registry.registerContext('board', () => 2); oldContext();
    expect(registry.snapshotContext()).toEqual({ board: 2 }); off(); expect(registry.snapshotContext()).toEqual({});
  });
  it('reads current selected state on demand and scopes it', () => {
    const registry = new SmartRegistry(); let count = 1;
    registry.registerContext('board', () => ({ count }), { operations: ['move'] }); count = 2;
    expect(registry.snapshotContext()).toEqual({ board: { count: 2 } }); expect(registry.getContextScopes()).toEqual({ board: { operations: ['move'] } });
  });
});

describe('client execution', () => {
  it('uses the HTTP transport, refreshed headers and public project identification', async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(answer([], 'Hello'))); vi.stubGlobal('fetch', fetch);
    const client = new SmartClient({ endpoint: '/chat', publishableKey: 'sf_pk_example', headers: async () => ({ authorization: 'Bearer session' }) });
    await client.send('hello');
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', headers: { 'x-smartfront-key': 'sf_pk_example', authorization: 'Bearer session' } });
    const payload = JSON.parse(fetch.mock.calls[0][1]?.body as string); expect(payload.protocolVersion).toBe(1); client.destroy();
  });
  it('reports structured HTTP errors and rejects malformed server responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in' } }, { status: 401 })));
    const client = new SmartClient({ endpoint: '/chat' }); await client.send('hello'); expect(client.getState().items.some((item) => item.kind === 'error' && item.text === 'Sign in')).toBe(true);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ protocolVersion: 2, actions: [] }))); await client.send('again');
    expect(client.getState().items.filter((item) => item.kind === 'error')).toHaveLength(2); client.destroy();
  });
  it('puts direct-route diagnostics on operation chips and keeps the reply path short', async () => {
    const client = new SmartClient({ endpoint: '/chat', transport: async () => ({ ...answer([action('noop')], ''), debug: { router: { by: 'direct' } } }) });
    client.registerOperation('noop', () => {}, { description: 'Noop' }); await client.send('noop');
    expect(client.getState().items.find((item) => item.kind === 'action')).toMatchObject({ debug: [{ router: { by: 'direct' } }] }); client.destroy();
  });
  it('caches snapshots and notifies only on updates', async () => {
    const client = new SmartClient({ endpoint: '/chat', transport: async () => answer() }); const notify = vi.fn(); const off = client.subscribe(notify);
    expect(client.getState()).toBe(client.getState()); const server = client.getServerSnapshot();
    await client.send('hello'); expect(notify).toHaveBeenCalled(); expect(client.getServerSnapshot()).toBe(server);
    off(); const count = notify.mock.calls.length; client.reset(); expect(notify).toHaveBeenCalledTimes(count); client.destroy();
  });
  it('runs sequentially and skips dependent operations after failure', async () => {
    const transport = vi.fn().mockResolvedValueOnce(answer([action('fail'), action('next', {}, 'a2')])).mockResolvedValue(answer([], 'Failed'));
    const client = new SmartClient({ endpoint: '/chat', transport }); const next = vi.fn();
    client.registerOperation('fail', () => { throw new Error('Oops'); }, { description: 'Fail' }); client.registerOperation('next', next, { description: 'Next' });
    await client.send('do it'); expect(next).not.toHaveBeenCalled(); expect(client.getState().items.some((item) => item.kind === 'action' && item.status === 'skipped')).toBe(true); client.destroy();
  });
  it('rejects dangerous bypass attempts, stale IDs, early and wrong-word approvals', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('delete')]) }); const run = vi.fn();
    client.registerOperation('delete', run, { description: 'Delete', danger: { word: 'delete', wait: 5 }, preview: () => 'Delete important task' });
    const pending = client.send('delete'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
    const item = client.getState().items.find((entry) => entry.kind === 'action')!;
    expect(() => { if (item.kind === 'action') item.call.operation = 'other'; }).toThrow();
    expect(client.confirm('stale', true, 'delete')).toBe(false); expect(client.confirm(item.id, true)).toBe(false);
    expect(client.confirm(item.id, true, 'delete')).toBe(false); vi.advanceTimersByTime(5000);
    expect(client.confirm(item.id, true, 'wrong')).toBe(false); expect(run).not.toHaveBeenCalled();
    expect(client.confirm(item.id, true, 'delete')).toBe(true); expect(client.confirm(item.id, true, 'delete')).toBe(false);
    await pending; expect(run).toHaveBeenCalledTimes(1); client.destroy();
  });
  it('cancellation blocks the remaining batch and notifies the backend', async () => {
    const transport = vi.fn().mockResolvedValueOnce(answer([action('confirm'), action('next', {}, 'a2')])).mockResolvedValue(answer());
    const client = new SmartClient({ endpoint: '/chat', transport }); const run = vi.fn();
    client.registerOperation('confirm', run, { description: 'Confirm', confirm: true }); client.registerOperation('next', run, { description: 'Next' });
    const pending = client.send('run'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
    client.confirm(client.getState().items.find((item) => item.kind === 'action')!.id, false); await pending;
    expect(run).not.toHaveBeenCalled(); expect(transport).toHaveBeenCalledTimes(2); client.destroy();
  });
  it('aborts in-flight responses on reset, even when transport ignores abort', async () => {
    let resolve!: (value: ReturnType<typeof answer>) => void;
    const client = new SmartClient({ endpoint: '/chat', transport: () => new Promise((done) => { resolve = done; }) });
    const pending = client.send('old'); client.reset(); resolve(answer([], 'old reply')); await pending;
    expect(client.getState().items).toEqual([]); expect(client.getState().busy).toBe(false); client.destroy();
  });
  it('rejects duplicate action IDs and validates malicious responses in the browser', async () => {
    const transport = vi.fn().mockResolvedValueOnce(answer([action('move', { taskId: 'missing', column: 'done' })])).mockResolvedValue(answer());
    const client = new SmartClient({ endpoint: '/chat', transport }); const run = vi.fn(); client.registerOperation('move', run, options);
    client.registerContext('board', () => ({ tasks: [{ id: 'T-1' }] })); await client.send('move missing'); expect(run).not.toHaveBeenCalled();
    const duplicateTransport = vi.fn().mockResolvedValueOnce(answer([action('next'), action('next')])).mockResolvedValue(answer());
    const other = new SmartClient({ endpoint: '/chat', transport: duplicateTransport }); other.registerOperation('next', run, { description: 'Next' });
    await other.send('twice'); expect(run).toHaveBeenCalledTimes(1); client.destroy(); other.destroy();
  });
  it('rechecks source context after the user confirms', async () => {
    let tasks = [{ id: 'T-1' }]; const run = vi.fn();
    const transport = vi.fn().mockResolvedValueOnce(answer([action('move', { taskId: 'T-1', column: 'done' })])).mockResolvedValue(answer());
    const client = new SmartClient({ endpoint: '/chat', transport }); client.registerOperation('move', run, { ...options, confirm: true }); client.registerContext('board', () => ({ tasks }));
    const pending = client.send('move'); await until(() => client.getState().items.some((item) => item.kind === 'action')); tasks = [];
    client.confirm(client.getState().items.find((item) => item.kind === 'action')!.id, true); await pending; expect(run).not.toHaveBeenCalled(); client.destroy();
  });
  it('caps multi-round execution at four and redacts operation results', async () => {
    const transport = vi.fn(async (_body: import('../packages/core/src').ChatRequest) => answer([action('query', {}, `a${transport.mock.calls.length}`)]));
    const client = new SmartClient({ endpoint: '/chat', transport }); client.registerOperation('query', () => ({ title: freeText('secret') }), { description: 'Query' });
    await client.send('query'); expect(transport).toHaveBeenCalledTimes(4);
    const body = transport.mock.calls[1][0] as unknown; expect(JSON.stringify(body)).not.toContain('secret'); client.destroy();
  });
  it('persists completed chats and clears history when changing guard mode', async () => {
    const client = new SmartClient({ endpoint: '/chat', persist: 'local', transport: async () => answer([], 'Hi') }); await client.send('hello');
    const restored = new SmartClient({ endpoint: '/chat', persist: 'local' }); expect(restored.getState().items).toHaveLength(2);
    restored.setGuard('no-guard'); expect(restored.getState().items).toEqual([]); client.destroy(); restored.destroy();
  });
  it('destroy rejects future sends and clears owned registrations', async () => {
    const client = new SmartClient({ endpoint: '/chat' }); client.registerOperation('x', () => {}, { description: 'x' }); client.destroy();
    await expect(client.send('hi')).rejects.toThrow('destroyed'); expect(client.registry.getAvailableOperations()).toEqual([]);
  });
});

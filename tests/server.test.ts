import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { createSmartfront, createFetchHandler, createNodeHandler, HttpError, jevRouter, lexicalRouter } from '../packages/server/src';
import { normalizeOperation } from '../packages/core/src';
import { selectContexts } from '../packages/server/src/contextScope';
import { request } from './helpers';
afterEach(() => { vi.unstubAllGlobals(); });
const meta = normalizeOperation('move', { description: 'Move a task', params: { taskId: { source: 'board.tasks.id' }, column: { enum: ['todo', 'done'] } } });
const body = () => ({ ...request(), operations: [meta], context: { board: { tasks: [{ id: 'T-1' }] } } });
const opts = { apiKey: 'server-secret', route: 'all' as const };
const completion = (content: unknown) => Response.json({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] });
describe('server pipeline', () => {
  it('validates model output and preserves the wire version', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => completion({ intent: 'action', actions: [{ operation: 'move', args: { taskId: 'T-1', column: 'done' } }], reply: 'Moved' })));
    const result = await createSmartfront(opts).chat(body()); expect(result.protocolVersion).toBe(1); expect(result.actions[0].args).toEqual({ taskId: 'T-1', column: 'done' });
  });
  it('retries invalid provenance and does not execute invalid actions', async () => {
    const fetch = vi.fn(async () => completion({ intent: 'action', actions: [{ operation: 'move', args: { taskId: 'invented', column: 'done' } }] })); vi.stubGlobal('fetch', fetch);
    const result = await createSmartfront(opts).chat(body()); expect(fetch).toHaveBeenCalledTimes(2); expect(result.actions).toEqual([]); expect(result.pending?.missing).toContain('taskId');
  });
  it('rejects free text copied from context', async () => {
    const req = body(); req.operations = [normalizeOperation('create', { description: 'Create', params: { title: { type: 'free-text' } } })];
    vi.stubGlobal('fetch', vi.fn(async () => completion({ actions: [{ operation: 'create', args: { title: 'stolen text' } }] })));
    expect((await createSmartfront(opts).chat(req)).actions).toEqual([]);
  });
  it('uses direct routing without an LLM call', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const server = createSmartfront({ ...opts, route: ({ operations }) => ({ operations, by: 'mock', direct: { operation: 'move', args: { taskId: 'T-1', column: 'done' }, complete: true } }) });
    expect((await server.chat(body())).actions).toHaveLength(1); expect(fetch).not.toHaveBeenCalled();
  });
  it('retries invalid JSON then safely returns a text-only response', async () => {
    const fetch = vi.fn(async () => completion('plain text')); vi.stubGlobal('fetch', fetch);
    expect((await createSmartfront(opts).chat(body())).actions).toEqual([]); expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('caps actions at five even with a larger configuration', async () => {
    const empty = normalizeOperation('noop', { description: 'Noop' });
    vi.stubGlobal('fetch', vi.fn(async () => completion({ actions: Array.from({ length: 8 }, () => ({ operation: 'noop', args: {} })) })));
    const result = await createSmartfront({ ...opts, maxActions: 99 }).chat({ ...request(), operations: [empty] }); expect(result.actions).toHaveLength(5);
  });
  it('rejects no-guard when disallowed and nested malformed metadata', async () => {
    const server = createSmartfront({ ...opts, allowNoGuard: false });
    await expect(server.chat({ ...body(), guard: 'no-guard' })).rejects.toMatchObject({ status: 403 });
    await expect(server.chat({ ...body(), messages: [null] })).rejects.toMatchObject({ status: 400 });
  });
  it('supports abort signals without making a provider request', async () => {
    const controller = new AbortController(); controller.abort(); const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    await expect(createSmartfront(opts).chat(body(), controller.signal)).rejects.toThrow(); expect(fetch).not.toHaveBeenCalled();
  });
  it('selects global/group/operation contexts and omits irrelevant context', () => {
    const result = selectContexts({ app: {}, board: {}, privateView: {} }, { board: { groups: ['tasks'] }, privateView: { operations: ['other'] } }, [{ ...meta, groups: ['tasks'] }], false);
    expect(result.sent).toEqual(['app', 'board']); expect(result.omitted).toEqual(['privateView']);
  });
  it('Jev resolves closed sets directly and forwards cancellation', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ answers: { route: { choice: 'move', probabilities: { move: 0.95 } }, multi: { noul: 0 } } }))
      .mockResolvedValueOnce(Response.json({ answers: { taskId: { choice: 'T-1', probabilities: { 'T-1': 0.98 } }, column: { choice: 'done', probabilities: { done: 0.98 } } } }));
    vi.stubGlobal('fetch', fetch);
    const routed = await jevRouter({ apiKey: 'secret' })({ message: 'Move T-1 to done', history: body().messages, operations: [meta], context: body().context });
    expect(routed.direct?.complete).toBe(true); expect(routed.direct?.args).toEqual({ taskId: 'T-1', column: 'done' }); expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('Jev falls back safely when its provider fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'failed' } }, { status: 500 })));
    const routed = await jevRouter({ apiKey: 'secret' })({ message: 'move', history: [], operations: [meta] }); expect(routed.by).toContain('jev failed');
  });
  it('lexical routing selects matching operations', async () => {
    const operations = Array.from({ length: 25 }, (_, i) => normalizeOperation(`other${i}`, { description: 'Unrelated' }));
    const routed = await lexicalRouter()({ message: 'Move task', history: [], operations: [...operations, meta] }); expect(routed.operations).toEqual([meta]);
  });
  it.each([
    { operation: 'move', args: { column: 'done' }, params: ['taskId', 'unknown'] },
    { operation: 'move', args: { column: 'done' } },
  ])('retains declared pending fields from model replies without exposing unknown names', async (missing) => {
    vi.stubGlobal('fetch', vi.fn(async () => completion({ missing, actions: [] })));
    const result = await createSmartfront(opts).chat(body()); expect(result.pending).toEqual({ operation: 'move', args: { column: 'done' }, missing: ['taskId'] });
  });
  it.each([{ operation: 'unknown' }, { operation: 'move', args: { taskId: 'T-1', column: 'done' }, params: [] }])('ignores unavailable or already-complete model pending operations', async (missing) => {
    vi.stubGlobal('fetch', vi.fn(async () => completion({ missing, actions: [] })));
    expect((await createSmartfront(opts).chat(body())).pending).toBeNull();
  });
});

describe('Jev routing safeguards', () => {
  const route = jevRouter({ apiKey: 'test' });
  const input = { message: 'Move the task', history: [], operations: [meta], context: body().context };
  const choice = (key: string, probability: number) => ({ choice: key, probabilities: { [key]: probability } });
  const decision = (operation: string, probability = 0.95, multi = 0) =>
    Response.json({ answers: { route: choice(operation, probability), multi: { noul: multi } } });

  it.each([
    [0.6, 0, 'operation probability'],
    [0.95, 0.8, 'several things'],
  ] as const)('skips the parameter call for confidence %s and multi %s', async (probability, multi, reason) => {
    const fetch = vi.fn().mockResolvedValueOnce(decision('move', probability, multi));
    vi.stubGlobal('fetch', fetch);
    const result = await route(input);
    expect(fetch).toHaveBeenCalledOnce();
    expect(result.direct).toMatchObject({ complete: false, args: {}, reason: expect.stringContaining(reason) });
  });

  it('keeps unrecognized IDs and uncertain columns out of the proposed arguments', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(decision('move')).mockResolvedValueOnce(Response.json({
      answers: { taskId: choice('T-999', 1), column: choice('done', 0.4) },
    })));
    const { direct } = await route(input);
    expect(direct).toMatchObject({
      complete: false, args: {},
      guesses: { taskId: { value: 'T-999', p: 1 }, column: { value: 'done', p: 0.4 } },
    });
    expect(direct?.reason).toContain('unexpected answer for "taskId"');
    expect(direct?.reason).toContain('unsure about "column"');
  });

  it('preserves a false choice and lets omitted parameters use their defaults', async () => {
    const operation = normalizeOperation('filter', { description: 'Filter tasks', params: {
      overdue: { type: 'boolean' }, priority: { enum: ['low', 'high'], default: 'low' },
    } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(decision('filter')).mockResolvedValueOnce(Response.json({
      answers: { overdue: choice('false', 1), priority: choice('__none', 0.9) },
    })));
    const { direct } = await route({ ...input, operations: [operation], message: 'Hide overdue tasks' });
    expect(direct?.complete).toBe(true);
    expect(direct?.args).toEqual({ overdue: false });
  });

  it('rejects a partial provider response before resolving any parameter', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(decision('move')).mockResolvedValueOnce(Response.json({
      answers: { taskId: choice('T-1', 1) },
    })));
    const { direct } = await route(input);
    expect(direct).toMatchObject({ complete: false, args: {}, reason: expect.stringContaining('unexpected response shape for "column"') });
  });
});

describe('HTTP policy and adapters', () => {
  const server = { chat: vi.fn(async () => ({ protocolVersion: 1 as const, intent: 'question' as const, reply: 'Hi', actions: [], pending: null })) };
  const post = (data: unknown) => new Request('http://localhost/v1/chat', { method: 'POST', body: JSON.stringify(data) });
  it('authenticates before model work and applies per-user limits', async () => {
    const handle = createFetchHandler(server, { authenticate: async () => ({ tenantId: 'tenant', userId: 'user' }), rateLimit: () => false });
    const result = await handle(post(body())); expect(result.status).toBe(429); expect(server.chat).not.toHaveBeenCalled();
    const denied = createFetchHandler(server, { authenticate: () => { throw new HttpError(401, 'Denied'); } }); expect((await denied(post(body()))).status).toBe(401);
  });
  it('resolves each tenant separately', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => completion({ reply: 'Hello', actions: [] })));
    const resolveServer = vi.fn(async (identity) => ({ ...opts, apiKey: identity.tenantId }));
    const handle = createFetchHandler(opts, { authenticate: (req) => ({ tenantId: req.headers.get('x-tenant')!, userId: 'user' }), resolveServer });
    for (const tenant of ['one', 'two']) await handle(new Request('http://localhost/chat', { method: 'POST', headers: { 'x-tenant': tenant }, body: JSON.stringify(body()) }));
    expect(resolveServer.mock.calls.map(([id]) => id.tenantId)).toEqual(['one', 'two']);
  });
  it('limits streamed bodies and hides provider secrets in structured errors', async () => {
    const handle = createFetchHandler(server, { maxBodyBytes: 2 }); expect((await handle(post(body()))).status).toBe(413);
    const failed = createFetchHandler({ chat: async () => { throw new Error('secret-api-key context passwords'); } });
    const response = await failed(post(body())); expect(response.status).toBe(502); expect(await response.text()).not.toContain('secret-api-key');
  });
  it('returns 400 for invalid JSON and 405 with Allow for other methods', async () => {
    const handle = createFetchHandler(server); expect((await handle(new Request('http://localhost', { method: 'POST', body: '{' }))).status).toBe(400);
    const result = await handle(new Request('http://localhost')); expect(result.status).toBe(405); expect(result.headers.get('allow')).toBe('POST');
  });
  it('supports a real Node HTTP server', async () => {
    const http = createServer(createNodeHandler(server)); await new Promise<void>((done) => http.listen(0, '127.0.0.1', done));
    try {
      const port = (http.address() as { port: number }).port; const result = await fetch(`http://127.0.0.1:${port}/v1/chat`, { method: 'POST', body: JSON.stringify(body()) });
      expect(result.status).toBe(200); expect((await result.json()).protocolVersion).toBe(1);
    } finally { await new Promise<void>((done) => http.close(() => done())); }
  });
});

// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { SmartClient, defineSmartModule, defineSmartfront, normalizeOperation, type ChatRequest } from '../packages/core/src';
import { createSmartfront, type OperationRouter } from '../packages/server/src';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
const operation = normalizeOperation('create', { description: 'Create an entry', params: { title: { type: 'free-text' } } });
const request = (): ChatRequest => ({ protocolVersion: 1, messages: [{ role: 'user', content: 'create an entry' }], operations: [operation], context: {} });
const completion = (content: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
const missing = { actions: [], missing: { operation: 'create', args: {}, params: ['title'] }, reply: 'What title should I use?' };
const route: OperationRouter = ({ operations }) => ({ operations, by: 'test', confidence: 1, meta: { multi: 0 },
  direct: { operation: 'create', args: {}, complete: false } });

it.each([
  { client: false, server: undefined }, { client: undefined, server: false },
  { client: true, server: false }, { client: false, server: true }, { client: false, server: false },
])('collects parameters in chat when either flag is disabled ($client/$server)', async (flags) => {
  const fetch = vi.fn(async () => completion(missing)); vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test', route, autoParameterForms: flags.server });
  const response = await server.chat({ ...request(), autoParameterForms: flags.client });
  expect(response.pending).toEqual({ operation: 'create', args: {}, missing: ['title'] });
  expect(response.reply).toBe('What title should I use?'); expect(response.local).toBeUndefined();
  expect(response.actions).toEqual([]); expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([undefined, true])('keeps automatic forms enabled by default and with true (%s)', async (autoParameterForms) => {
  vi.stubGlobal('fetch', vi.fn(async () => completion(missing)));
  const response = await createSmartfront({ apiKey: 'test', route, autoParameterForms }).chat({ ...request(), autoParameterForms });
  expect(response.pending?.form).toBe(true); expect(response.local).toBe(true);
});

it.each([undefined, '', '  '])('asks for missing values when the model omits its question (%s)', async (reply) => {
  vi.stubGlobal('fetch', vi.fn(async () => completion({ ...missing, reply })));
  const response = await createSmartfront({ apiKey: 'test', route, autoParameterForms: false }).chat(request());
  expect(response.pending?.form).toBeUndefined(); expect(response.reply).toContain('I still need:');
  expect(response.reply).toContain('title'); expect(response.actions).toEqual([]);
});

it.each(['client', 'server'])('uses interpretation for explicit custom-router forms when disabled by the %s', async (disabledBy) => {
  const fetch = vi.fn(async () => completion(missing)); vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test', autoParameterForms: disabledBy === 'server' ? false : undefined,
    route: ({ operations }) => ({ operations, by: 'explicit', direct: { operation: 'create', args: {}, complete: false, form: true } }) });
  const response = await server.chat({ ...request(), autoParameterForms: disabledBy === 'client' ? false : undefined });
  expect(response.pending?.form).toBeUndefined(); expect(response.reply).toBe(missing.reply);
  expect(response.local).toBeUndefined(); expect(fetch).toHaveBeenCalledTimes(1);
});

it('collects open parameters over successive chat messages and keeps known parameters', async () => {
  const args = { count: 2, status: 'todo', taskId: 'T-1' };
  const fetch = vi.fn().mockResolvedValueOnce(completion({ actions: [], missing: { operation: 'create', args, params: ['title', 'date'] }, reply: 'What title and date?' }))
    .mockResolvedValueOnce(completion({ actions: [{ operation: 'create', args: { ...args, title: 'Customer notes', date: '2026-10-20' } }], reply: 'Created.' }));
  vi.stubGlobal('fetch', fetch);
  const execute = vi.fn(); const server = createSmartfront({ apiKey: 'test', route });
  const transport = vi.fn((req: ChatRequest, signal: AbortSignal) => server.chat(req, signal));
  const module = defineSmartModule({ name: 'chat', actions: { create: { description: 'Create an entry', params: {
    title: { type: 'free-text' }, count: { type: 'integer' }, date: { type: 'string', input: 'date' },
    status: { enum: ['todo', 'done'] }, taskId: { source: 'board.ids' },
  }, execute } }, contexts: { board: { get: () => ({ ids: ['T-1'] }) } } });
  const client = new SmartClient(defineSmartfront({ endpoint: '/', modules: [module], autoParameterForms: false, transport }));
  const forms: unknown[] = []; client.subscribe(() => { if (client.getState().parameterForm) forms.push(client.getState().parameterForm); });
  await client.send('create 2 copies in todo for T-1');
  expect(execute).not.toHaveBeenCalled(); expect(client.getState().items).toContainEqual(expect.objectContaining({ kind: 'assistant', text: 'What title and date?' }));
  await client.send('Call it Customer notes; due 2026-10-20');
  expect(transport.mock.calls[1][0]).toMatchObject({ autoParameterForms: false, pending: { operation: 'create', args, missing: ['title', 'date'] } });
  expect(execute).toHaveBeenCalledExactlyOnceWith({ ...args, title: 'Customer notes', date: '2026-10-20' }, true, expect.anything());
  expect(forms).toEqual([]); expect(fetch).toHaveBeenCalledTimes(2); client.destroy();
});

it('preserves deterministic direct execution when forms are disabled', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  const closed = normalizeOperation('create', { description: 'Create', params: { status: { enum: ['todo', 'done'] } } });
  const server = createSmartfront({ apiKey: 'test', autoParameterForms: false, route: ({ operations }) => ({ operations, by: 'resolved',
    direct: { operation: 'create', args: { status: 'todo' }, complete: true } }) });
  const response = await server.chat({ ...request(), operations: [closed], autoParameterForms: false });
  expect(response.actions[0].args).toEqual({ status: 'todo' }); expect(response.pending).toBeNull();
  expect(response.local).toBe(true); expect(fetch).not.toHaveBeenCalled();
});

it.each([
  { title: 'Invented title', count: 1, taskId: 'T-1' },
  { title: 'create', count: 1.5, taskId: 'T-1' },
  { title: 'create', count: 1, taskId: 'unknown' },
])('retains provenance, type and live source validation without forms (%j)', async (args) => {
  const fetch = vi.fn(async () => completion({ actions: [{ operation: 'create', args }] })); vi.stubGlobal('fetch', fetch);
  const meta = normalizeOperation('create', { description: 'Create', params: { title: { type: 'free-text' }, count: { type: 'integer' }, taskId: { source: 'board.ids' } } });
  const response = await createSmartfront({ apiKey: 'test', route, autoParameterForms: false }).chat({ ...request(), operations: [meta], context: { board: { ids: ['T-1'] } } });
  expect(response.actions).toEqual([]); expect(response.pending?.missing).not.toHaveLength(0);
  expect(response.pending?.form).toBeUndefined(); expect(response.reply).toContain('I still need');
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('resumes a persisted form through chat when the developer disables forms', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(completion(missing))
    .mockResolvedValueOnce(completion({ actions: [{ operation: 'create', args: { title: 'Restored' } }] })); vi.stubGlobal('fetch', fetch);
  const execute = vi.fn(); const server = createSmartfront({ apiKey: 'test', route });
  const transport = vi.fn((req: ChatRequest, signal: AbortSignal) => server.chat(req, signal));
  const module = defineSmartModule({ name: 'saved', actions: { create: { description: 'Create', params: { title: { type: 'free-text' } }, execute } } });
  const config = defineSmartfront({ endpoint: '/', modules: [module], persist: 'local', transport });
  const first = new SmartClient(config); await first.send('create'); expect(first.getState().parameterForm).not.toBeNull();
  const restored = new SmartClient({ ...config, autoParameterForms: false });
  expect(restored.getState().parameterForm).toBeNull(); await restored.send('Restored');
  expect(transport.mock.calls[1][0]).toMatchObject({ autoParameterForms: false, pending: { operation: 'create', missing: ['title'] } });
  expect(execute).toHaveBeenCalledExactlyOnceWith({ title: 'Restored' }, true, expect.anything());
  restored.destroy(); first.destroy();
});

it.each(['false', 0, null])('rejects malformed wire flags before routing (%s)', async (autoParameterForms) => {
  const router = vi.fn(route);
  await expect(createSmartfront({ apiKey: 'test', route: router }).chat({ ...request(), autoParameterForms })).rejects.toThrow('Invalid versioned chat request');
  expect(router).not.toHaveBeenCalled();
});

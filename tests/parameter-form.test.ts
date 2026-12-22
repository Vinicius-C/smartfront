// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { SmartClient, defineSmartModule, defineSmartfront, freeText, HIDDEN_TEXT, parameterFields, parameterValueText, parseParameterValues, normalizeOperation } from '../packages/core/src';
import { createSmartfront } from '../packages/server/src';
import { answer, until } from './helpers';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
const routeAnswer = (probability = 0.98, multi = 0) => Response.json({ answers: { route: { choice: 'create', probabilities: { create: probability } }, multi: { noul: multi } } });
function fixture(options: { confirmation?: boolean; persist?: boolean; guard?: 'strict' | 'no-guard' } = {}) {
  const run = vi.fn((args: Record<string, unknown>) => ({ saved: true, title: freeText(String(args.title)) }));
  const state = { ids: ['T-1'] };
  const module = defineSmartModule({ name: 'forms', actions: { create: {
    description: 'Create an entry', params: {
      title: { type: 'free-text' }, quantity: { type: 'integer', default: 1 }, budget: { type: 'number', required: false },
      approved: { type: 'boolean', required: false }, tags: { type: 'string[]', required: false }, scores: { type: 'number[]', required: false },
      mode: { enum: ['todo', 'done'], default: 'todo', required: false }, taskId: { source: 'board.ids', required: false },
      notes: { type: 'string', required: false, input: { type: 'textarea', label: 'Details', placeholder: 'Optional notes' } },
      date: { type: 'string', required: false, input: 'date' },
    }, confirmation: options.confirmation ? { type: 'danger', word: 'CREATE', wait: 0 } : undefined, execute: run,
    preview: ({ title, quantity }) => `Create ${quantity} ${title}`,
  } }, contexts: { board: { get: () => state } } });
  const fetch = vi.fn(async (input: RequestInfo | URL) => String(input).includes('/alpha/decisions') ? routeAnswer()
    : Response.json({ choices: [{ message: { content: JSON.stringify({ intent: 'action', actions: [], missing: { operation: 'create', args: {}, params: ['title'] }, reply: 'What title should I use?' }) } }] }));
  vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test', debug: true });
  const transport = vi.fn((req, signal) => server.chat(req, signal));
  const config = defineSmartfront({ endpoint: '/', modules: [module], persist: options.persist ? 'local' : false, guard: options.guard ?? 'strict', transport });
  return { run, state, fetch, transport, config, client: new SmartClient(config) };
}
it('interprets the request before collecting missing typed values, then finishes form results locally', async () => {
  const { client, run, fetch, transport } = fixture();
  await client.send('create an entry'); const form = client.getState().parameterForm!;
  expect(fetch).toHaveBeenCalledTimes(2); expect(fetch.mock.calls[0][0]).toContain('/alpha/decisions');
  expect(form.fields.find((field) => field.name === 'quantity')).toMatchObject({ type: 'integer', required: true, input: { type: 'number' } });
  expect(form.fields.find((field) => field.name === 'budget')).toMatchObject({ required: false, input: { type: 'number' } });
  expect(form.fields.find((field) => field.name === 'approved')?.input.type).toBe('select');
  expect(form.fields.find((field) => field.name === 'tags')?.input.type).toBe('textarea');
  expect(form.fields.find((field) => field.name === 'taskId')?.options).toEqual([{ value: 'T-1', label: 'T-1' }]);
  expect(form.fields.find((field) => field.name === 'notes')?.input).toEqual({ type: 'textarea', label: 'Details', placeholder: 'Optional notes' });
  expect(form.fields.find((field) => field.name === 'date')?.input.type).toBe('date');
  expect(await client.submitParameters(form.id, { title: 'New task', quantity: '2', budget: '2.5', approved: 'false', tags: 'a,b\nc', scores: '1,2.5', taskId: 'T-1', ignored: 'not exposed' })).toBe(true);
  expect(run).toHaveBeenCalledWith({ title: 'New task', quantity: 2, budget: 2.5, approved: false, tags: ['a', 'b', 'c'], scores: [1, 2.5], taskId: 'T-1', mode: 'todo' }, true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(client.getState().parameterForm).toBeNull(); expect(client.getState().items).toContainEqual(expect.objectContaining({ status: 'done', result: { saved: true, title: HIDDEN_TEXT } }));
  expect(transport).toHaveBeenCalledTimes(1); expect(fetch).toHaveBeenCalledTimes(2); client.destroy();
});
it('preserves optional omissions, defaults and no-guard result behavior', async () => {
  const { client, run } = fixture({ guard: 'no-guard' }); await client.send('create');
  expect(await client.submitParameters(client.getState().parameterForm!.id, { title: 'Title', budget: '', approved: '' })).toBe(true);
  expect(run).toHaveBeenCalledWith({ title: 'Title', quantity: 1, mode: 'todo' }, true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(client.getState().items).toContainEqual(expect.objectContaining({ result: { saved: true, title: 'Title' } })); client.destroy();
});
it('rejects missing values, fractional integers, invalid numbers/enums/IDs and leaves the form editable', async () => {
  const { client, run, fetch } = fixture(); await client.send('create'); const id = client.getState().parameterForm!.id;
  expect(await client.submitParameters(id, { quantity: '1.5', budget: 'bad', mode: 'unknown', taskId: 'missing', approved: 'maybe', scores: 'x' })).toBe(false);
  expect(client.getState().parameterForm?.errors).toEqual(expect.arrayContaining(['Missing title', expect.stringContaining('integer'), expect.stringContaining('number'), expect.stringContaining('existing board.ids')]));
  expect(run).not.toHaveBeenCalled(); expect(fetch).toHaveBeenCalledTimes(2);
  expect(await client.submitParameters(id, { title: 'Fixed' })).toBe(true); client.destroy();
});
it('keeps confirmation/typed-word enforcement and revalidates source values after approval', async () => {
  const { client, run, state, fetch } = fixture({ confirmation: true }); await client.send('create'); const form = client.getState().parameterForm!;
  const pending = client.submitParameters(form.id, { title: 'Reviewed', taskId: 'T-1' });
  await until(() => client.getState().items.some((item) => item.kind === 'action'));
  const item = client.getState().items.find((item) => item.kind === 'action')!;
  expect(await client.submitParameters(form.id, { title: 'duplicate' })).toBe(false);
  expect(client.confirm(item.id, true, 'wrong')).toBe(false); expect(run).not.toHaveBeenCalled();
  state.ids = []; expect(client.confirm(item.id, true, 'CREATE')).toBe(true); expect(await pending).toBe(false);
  expect(run).not.toHaveBeenCalled(); expect(fetch).toHaveBeenCalledTimes(2); client.destroy();
});
it('cancels forms, rejects stale form IDs and clears forms on a new message, reset or guard change', async () => {
  const { client, run } = fixture(); await client.send('create'); const first = client.getState().parameterForm!.id;
  expect(client.cancelParameters('wrong')).toBe(false); expect(client.cancelParameters(first)).toBe(true);
  expect(await client.submitParameters(first, { title: 'stale' })).toBe(false);
  await client.send('create'); const second = client.getState().parameterForm!.id; await client.send('create');
  expect(client.getState().parameterForm!.id).not.toBe(second); client.reset(); expect(client.getState().parameterForm).toBeNull();
  await client.send('create'); client.setGuard('no-guard'); expect(client.getState().parameterForm).toBeNull(); expect(run).not.toHaveBeenCalled();
  client.destroy(); await expect(client.submitParameters('x', {})).rejects.toThrow('destroyed');
});
it('rejects a removed registration and reports context/serialization errors without executing', async () => {
  const { client, config, run } = fixture(); await client.send('create'); let id = client.getState().parameterForm!.id;
  const off = client.registerContext('bad', () => { throw new Error('context unavailable'); });
  expect(await client.submitParameters(id, { title: 'Title' })).toBe(false); expect(client.getState().parameterForm?.errors).toContain('context unavailable'); off();
  const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic;
  expect(await client.submitParameters(id, { title: cyclic })).toBe(false);
  client.registry.clear(); expect(await client.submitParameters(id, { title: 'Title' })).toBe(false);
  expect(client.getState().parameterForm?.errors[0]).toContain('registration changed'); client.destroy();
  const other = new SmartClient(config); await other.send('create'); id = other.getState().parameterForm!.id;
  expect(await other.submitParameters(id, { title: 'Valid' })).toBe(true); expect(run).toHaveBeenCalledTimes(1); other.destroy();
});
it('restores a pending form with a fresh identity and the current module registration', async () => {
  const { client, config } = fixture({ persist: true }); await client.send('create'); const oldId = client.getState().parameterForm!.id;
  const restored = new SmartClient(config); expect(restored.getState().parameterForm?.operation).toBe('create');
  expect(restored.getState().parameterForm?.id).not.toBe(oldId);
  expect(await restored.submitParameters(restored.getState().parameterForm!.id, { title: 'Restored' })).toBe(true); restored.destroy(); client.destroy();
});
it('does not trust suggested free text as user provenance and handles operation exceptions', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer(), pending: { operation: 'fail', args: { text: 'invented' }, missing: ['text'], form: true }, local: true }) });
  client.registerOperation('fail', () => { throw new Error('domain failure'); }, { description: 'Fail', params: { text: { type: 'free-text' } } });
  await client.send('run'); const form = client.getState().parameterForm!; expect(form.args).toEqual({});
  expect(await client.submitParameters(form.id, {})).toBe(false); expect(await client.submitParameters(form.id, { text: 'User typed this' })).toBe(false);
  expect(client.getState().items).toContainEqual(expect.objectContaining({ error: 'domain failure' })); client.destroy();
});
it('seeds required checkbox overrides with false and allows optional unchecked omission', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer(), pending: { operation: 'flags', args: {}, missing: ['flag'], form: true } }) });
  client.registerOperation('flags', run, { description: 'Flags', params: { flag: { type: 'boolean', input: 'checkbox' }, optional: { type: 'boolean', required: false, input: 'checkbox' } } });
  await client.send('flags'); const form = client.getState().parameterForm!;
  expect(form.args).toEqual({ flag: false }); expect(await client.submitParameters(form.id, {})).toBe(true); expect(run).toHaveBeenCalledWith({ flag: false }, true, expect.objectContaining({ chat: expect.any(Object) })); client.destroy();
});
it('keeps the closed-set fast path local even when the operation returns a result', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(routeAnswer()).mockResolvedValueOnce(Response.json({ answers: { flag: { choice: 'false', probabilities: { false: 0.98 } } } })); vi.stubGlobal('fetch', fetch);
  const module = defineSmartModule({ name: 'closed', actions: { create: { description: 'Create', params: { flag: { type: 'boolean' } }, execute: ({ flag }) => ({ flag }) } } });
  const server = createSmartfront({ apiKey: 'test' }); const transport = vi.fn((req, signal) => server.chat(req, signal));
  const client = new SmartClient({ endpoint: '/', modules: [module], transport }); await client.send('create with false');
  expect(client.getState().parameterForm).toBeNull(); expect(fetch).toHaveBeenCalledTimes(2); expect(transport).toHaveBeenCalledTimes(1);
  expect(client.getState().items).toContainEqual(expect.objectContaining({ status: 'done', result: { flag: false } })); client.destroy();
});
it.each([[0.5, 0], [0.98, 0.9]])('retains LLM interpretation when single-operation intent is uncertain (%s/%s)', async (probability, multi) => {
  const fetch = vi.fn().mockResolvedValueOnce(routeAnswer(probability, multi)).mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ intent: 'question', reply: 'Which entry?', actions: [] }) } }] })); vi.stubGlobal('fetch', fetch);
  const meta = normalizeOperation('create', { description: 'Create', params: { text: { type: 'string' } } });
  const response = await createSmartfront({ apiKey: 'test' }).chat({ protocolVersion: 1, messages: [{ role: 'user', content: 'do something' }], operations: [meta], context: {} });
  expect(response.local).toBeUndefined(); expect(fetch).toHaveBeenCalledTimes(2);
});
it('interprets unresolved closed choices before falling back to a form', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(routeAnswer()).mockResolvedValueOnce(Response.json({ error: { message: 'unavailable' } }, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ actions: [], missing: { operation: 'create', args: {}, params: ['choice'] }, reply: 'Which choice?' }) } }] }));
  vi.stubGlobal('fetch', fetch);
  const meta = normalizeOperation('create', { description: 'Create', params: { choice: { enum: ['a', 'b'] } } });
  const response = await createSmartfront({ apiKey: 'test' }).chat({ protocolVersion: 1, messages: [{ role: 'user', content: 'create' }], operations: [meta], context: {} });
  expect(response.pending?.form).toBe(true); expect(fetch).toHaveBeenCalledTimes(3);
});
it('interprets an exact operation name and supports explicit custom-router form decisions', async () => {
  const fetch = vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ actions: [], missing: { operation: 'create', args: {}, params: ['title'] } }) } }] })); vi.stubGlobal('fetch', fetch);
  const operations = [normalizeOperation('create', { description: 'Create', params: { title: { type: 'string' } } })];
  const req = { protocolVersion: 1, messages: [{ role: 'user', content: 'create' }], operations, context: {} };
  expect((await createSmartfront({ apiKey: 'test', route: 'lexical' }).chat(req)).pending?.form).toBe(true); expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockClear();
  const custom = createSmartfront({ apiKey: 'test', route: ({ operations }) => ({ operations, by: 'explicit', direct: { operation: 'create', args: {}, complete: false, form: true } }) });
  expect((await custom.chat(req)).pending?.form).toBe(true); expect(fetch).not.toHaveBeenCalled();
});
it('parses array controls and formats optional values without changing declared metadata', () => {
  const meta = normalizeOperation('test', { description: 'Test', params: { values: { type: 'number[]', source: 'data.ids' }, optional: { type: 'string', required: false } } });
  const fields = parameterFields(meta, { data: { ids: [1, 2] } }); expect(fields[0].input.type).toBe('select');
  expect(parseParameterValues(fields, { values: '1, 2\n3', optional: null })).toEqual({ values: ['1', '2', '3'] });
  expect(parameterValueText(['a', 'b'])).toBe('a\nb'); expect(parameterValueText(null)).toBe(''); expect(parameterValueText(false)).toBe('false');
});

// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { SmartClient, freeText, normalizeOperation, type ChatRequest } from '../packages/core/src';
import { createSmartfront } from '../packages/server/src';

afterEach(() => vi.unstubAllGlobals());
const decision = (operation: string) => Response.json({ answers: {
  route: { choice: operation, probabilities: { [operation]: 0.98 } }, multi: { noul: 0 },
} });
const model = (content: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
const request = (message: string, operations: ChatRequest['operations'], context = {}): ChatRequest => ({
  protocolVersion: 1, messages: [{ role: 'user', content: message }], operations, context,
});

it('runs "list all test tasks" with the supplied text and summarizes results without opening a form', async () => {
  const tasks = [{ id: 'T-1', title: 'A test task' }, { id: 'T-2', title: 'Write docs' }];
  const fetch = vi.fn().mockResolvedValueOnce(decision('listTasks'))
    .mockResolvedValueOnce(Response.json({ answers: { text: { noul: 0.99 } } }))
    .mockResolvedValueOnce(model({ actions: [{ operation: 'listTasks', args: { text: 'test' } }], reply: 'Listed matching tasks.' }))
    .mockResolvedValueOnce(decision('__question'))
    .mockResolvedValueOnce(model({ intent: 'question', actions: [], reply: 'Found one matching task.' }));
  vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test', debug: true });
  const transport = vi.fn((req: ChatRequest, signal?: AbortSignal) => server.chat(req, signal));
  const client = new SmartClient({ endpoint: '/', transport });
  const execute = vi.fn((args: Record<string, unknown>) => ({ ids: tasks.filter((task) => task.title.includes(String(args.text))).map((task) => task.id) }));
  client.registerContext('board', () => ({ tasks: tasks.map((task) => ({ ...task, title: freeText(task.title) })) }));
  client.registerOperation('listTasks', execute, { description: 'List tasks, optionally filtered by text', params: {
    text: { type: 'free-text', required: false, description: 'Words to match in task titles' },
  } });
  await client.send('list all test tasks');
  expect(execute).toHaveBeenCalledExactlyOnceWith({ text: 'test' }, true, expect.anything());
  expect(client.getState().parameterForm).toBeNull();
  expect(client.getState().items).toContainEqual(expect.objectContaining({ kind: 'assistant', text: 'Found one matching task.' }));
  expect(client.getState().items).toContainEqual(expect.objectContaining({ status: 'done', result: { ids: ['T-1'] } }));
  expect(transport).toHaveBeenCalledTimes(2); expect(fetch).toHaveBeenCalledTimes(5);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain('A test task'); client.destroy();
});

it('runs without a form or extraction when Jev decides an optional filter was omitted', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('listTasks'))
    .mockResolvedValueOnce(Response.json({ answers: { text: { noul: 0.01 } } }));
  vi.stubGlobal('fetch', fetch);
  const operation = normalizeOperation('listTasks', { description: 'List tasks', params: { text: { type: 'free-text', required: false } } });
  const response = await createSmartfront({ apiKey: 'test' }).chat(request('list all tasks', [operation]));
  expect(response.actions[0].args).toEqual({}); expect(response.pending).toBeNull(); expect(response.local).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([
  { message: 'create a task called test', param: { type: 'free-text' as const }, value: 'test' },
  { message: 'create 3 copies', param: { type: 'integer' as const }, value: 3 },
])('extracts an open parameter from "$message" instead of forcing manual entry', async ({ message, param, value }) => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('create'))
    .mockResolvedValueOnce(model({ actions: [{ operation: 'create', args: { value } }] })); vi.stubGlobal('fetch', fetch);
  const operation = normalizeOperation('create', { description: 'Create an entry', params: { value: param } });
  const response = await createSmartfront({ apiKey: 'test' }).chat(request(message, [operation]));
  expect(response.actions[0].args).toEqual({ value }); expect(response.pending).toBeNull(); expect(fetch).toHaveBeenCalledTimes(2);
});

it('lets the model recover a failed closed-set decision using explicit user parameters', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('move'))
    .mockResolvedValueOnce(Response.json({ error: { message: 'unavailable' } }, { status: 500 }))
    .mockResolvedValueOnce(model({ actions: [{ operation: 'move', args: { taskId: 'T-1', column: 'done' } }] })); vi.stubGlobal('fetch', fetch);
  const operation = normalizeOperation('move', { description: 'Move a task', params: {
    taskId: { source: 'board.tasks.id' }, column: { enum: ['todo', 'done'] },
  } });
  const response = await createSmartfront({ apiKey: 'test' }).chat(request('move T-1 to done', [operation], { board: { tasks: [{ id: 'T-1' }] } }));
  expect(response.actions[0].args).toEqual({ taskId: 'T-1', column: 'done' }); expect(response.pending).toBeNull();
});

it('opens a named task select only when interpretation still cannot identify the task', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('move'))
    .mockResolvedValueOnce(Response.json({ answers: {
      taskId: { choice: '__none', probabilities: { __none: 0.98 } }, column: { choice: 'done', probabilities: { done: 0.98 } },
    } }))
    .mockResolvedValueOnce(model({ actions: [], missing: { operation: 'move', args: { column: 'done' }, params: ['taskId'] }, reply: 'Which task should I move?' }));
  vi.stubGlobal('fetch', fetch);
  const server = createSmartfront({ apiKey: 'test' }); const execute = vi.fn();
  const client = new SmartClient({ endpoint: '/', transport: (req, signal) => server.chat(req, signal) });
  client.registerContext('board', () => ({ tasks: [{ id: 'T-1', title: freeText('Review design') }] }));
  client.registerOperation('move', execute, { description: 'Move task', params: { taskId: { source: 'board.tasks.id' }, column: { enum: ['todo', 'done'] } } });
  await client.send('move a task to done'); const form = client.getState().parameterForm!;
  expect(execute).not.toHaveBeenCalled(); expect(form.args).toEqual({ column: 'done' });
  expect(form.fields[0].options).toEqual([{ value: 'T-1', label: 'Review design' }]);
  expect(await client.submitParameters(form.id, { taskId: 'T-1' })).toBe(true);
  expect(execute).toHaveBeenCalledExactlyOnceWith({ taskId: 'T-1', column: 'done' }, true, expect.anything());
  expect(fetch).toHaveBeenCalledTimes(3); client.destroy();
});

it('rejects invented free text after interpretation and leaves it for the user to supply', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('create'))
    .mockImplementation(async () => model({ actions: [{ operation: 'create', args: { title: 'Invented title' } }] })); vi.stubGlobal('fetch', fetch);
  const operation = normalizeOperation('create', { description: 'Create a task', params: { title: { type: 'free-text' } } });
  const response = await createSmartfront({ apiKey: 'test' }).chat(request('create a task', [operation]));
  expect(response.actions).toEqual([]); expect(response.pending).toEqual({ operation: 'create', args: {}, missing: ['title'], form: true });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('does not interrupt a multi-operation response with a single-operation form', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(decision('create'))
    .mockResolvedValueOnce(model({ actions: [{ operation: 'create', args: { title: 'test' } }], missing: { operation: 'create', args: {}, params: ['title'] } }));
  vi.stubGlobal('fetch', fetch);
  const operation = normalizeOperation('create', { description: 'Create a task', params: { title: { type: 'free-text' } } });
  const response = await createSmartfront({ apiKey: 'test' }).chat(request('create a test task and another task', [operation]));
  expect(response.actions).toHaveLength(1); expect(response.pending?.form).toBeUndefined(); expect(response.local).toBeUndefined();
});

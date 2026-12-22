import { afterEach, expect, it, vi } from 'vitest';
import { SmartClient, createChatController, type ChatEvent } from '../packages/core/src';
import { action, answer, until } from './helpers';
import { formModule, formResponse } from './form-fixture';

afterEach(() => vi.useRealTimers());
it('supports an entire form workflow with bound headless commands and typed events', async () => {
  const run = vi.fn(); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport }); const chat = createChatController(client);
  const events: ChatEvent[] = []; const stop = chat.subscribeEvents((event) => events.push(event));
  const notify = vi.fn(); const off = chat.subscribe(notify); const initial = chat.getServerSnapshot();
  chat.previewContext('create'); expect(chat.getState().contextEstimate).not.toBeNull();
  await chat.send('create'); const form = chat.getState().parameterForm!;
  expect(events.some((event) => event.type === 'parameters' && event.form?.id === form.id)).toBe(true);
  const { submitParameters } = chat;
  expect(await submitParameters(form.id, { title: 'An entry', count: '2' })).toBe(true);
  expect(run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'An entry', count: 2 }), true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(events.some((event) => event.type === 'action' && event.item.status === 'done')).toBe(true);
  expect(chat.getState().parameterForm).toBeNull(); expect(transport).toHaveBeenCalledTimes(1);
  await chat.send('create again'); expect(chat.cancelParameters(chat.getState().parameterForm!.id)).toBe(true);
  chat.setGuard('no-guard'); expect(chat.getState().guard).toBe('no-guard'); expect(events.some((event) => event.type === 'reset')).toBe(true);
  expect(chat.getServerSnapshot()).toBe(initial); expect(notify).toHaveBeenCalled();
  stop(); off(); const count = events.length; chat.reset(); expect(events).toHaveLength(count); client.destroy();
});
it('reports messages, failures, usage and context without replaying old items or mounting UI', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([], 'Welcome'), usage: {
    llmCalls: 1, inputTokens: 10, outputTokens: 2, cost: 0.001, context: { sent: [], omitted: [], truncated: false },
  } }) });
  const chat = createChatController(client); await chat.send('old'); const events: ChatEvent[] = [];
  const off = chat.subscribeEvents((event) => events.push(event)); chat.previewContext(); await chat.send('new');
  expect(events.filter((event) => event.type === 'message').map((event) => event.item.text)).toEqual(['new', 'Welcome']);
  expect(events.some((event) => event.type === 'usage' && event.usage[0]?.inputTokens === 10)).toBe(true);
  client.registerContext('bad', () => { throw new Error('Invalid context'); }); chat.previewContext();
  expect(events.some((event) => event.type === 'context' && event.error === 'Invalid context')).toBe(true);
  await chat.send('fail'); expect(events.some((event) => event.type === 'message' && event.item.kind === 'error')).toBe(true);
  expect(chat.getState().busy).toBe(false); off(); client.destroy();
});
it('keeps dangerous confirmation in the engine when the developer renders every control', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('remove')]), local: true }) });
  client.registerOperation('remove', run, { description: 'Remove', danger: { word: 'REMOVE', wait: 0 } });
  const chat = createChatController(client); const states: string[] = [];
  const off = chat.subscribeEvents((event) => { if (event.type === 'action') states.push(event.item.status); });
  const turn = chat.send('remove'); await until(() => chat.getState().activity === 'confirming');
  const item = chat.getState().items.find((item) => item.kind === 'action')!;
  expect(chat.confirm(item.id, true)).toBe(false); expect(chat.confirm(item.id, true, 'wrong')).toBe(false); expect(run).not.toHaveBeenCalled();
  expect(chat.confirm(item.id, true, 'REMOVE')).toBe(true); await turn;
  expect(states).toContain('awaiting_confirm'); expect(states).toContain('running'); expect(states).toContain('done');
  off(); client.destroy();
});
it('isolates event callback failures and stops notifications on unsubscribe/destroy', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const client = new SmartClient({ endpoint: '/', transport: async () => answer() }); const chat = createChatController(client);
  const events = vi.fn(() => { throw new Error('Consumer failed'); }); const off = chat.subscribeEvents(events);
  await chat.send('hello'); expect(chat.getState().busy).toBe(false); expect(log).toHaveBeenCalled();
  off(); events.mockClear(); await chat.send('again'); expect(events).not.toHaveBeenCalled();
  chat.subscribeEvents(events); client.destroy(); events.mockClear(); client.cancel(); expect(events).not.toHaveBeenCalled(); log.mockRestore();
});
it('prevents event-driven duplicate sends and cancels before invoking a transport', async () => {
  const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/', transport }); const chat = createChatController(client);
  const off = chat.subscribeEvents((event) => { if (event.type === 'message' && event.item.kind === 'user') void chat.send('duplicate'); });
  await chat.send('hello'); expect(transport).toHaveBeenCalledTimes(1); off();
  const stop = chat.subscribeEvents((event) => { if (event.type === 'activity' && event.activity === 'waiting') chat.cancel(); });
  await chat.send('cancel'); expect(transport).toHaveBeenCalledTimes(1); expect(chat.getState()).toMatchObject({ busy: false, activity: null });
  stop(); client.destroy();
});
it('provides local preview observation and cleans up pending debounce work', () => {
  vi.useFakeTimers(); const client = new SmartClient({ endpoint: '/' }); const chat = createChatController(client);
  const off = chat.observeContextPreview(); chat.scheduleContextPreview('draft'); vi.advanceTimersByTime(200);
  expect(chat.getState().contextEstimate!.messageCount).toBe(1); off(); client.destroy(); expect(vi.getTimerCount()).toBe(0);
});
it('does not run an operation when a custom activity handler cancels during execution presentation', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('save')]), local: true }) });
  client.registerOperation('save', run, { description: 'Save' }); const chat = createChatController(client);
  const off = chat.subscribeEvents((event) => { if (event.type === 'activity' && event.activity === 'executing') chat.cancel(); });
  await chat.send('save'); expect(run).not.toHaveBeenCalled(); expect(chat.getState()).toMatchObject({ busy: false, activity: null });
  expect(chat.getState().items.filter((item) => item.kind === 'action')).toEqual([]); off(); client.destroy();
});
it('keeps form submission busy before publishing user events and honors event-driven reset', async () => {
  const run = vi.fn(); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport }); const chat = createChatController(client);
  await chat.send('create');
  const off = chat.subscribeEvents((event) => { if (event.type === 'message' && event.item.kind === 'user') void chat.send('duplicate'); });
  await chat.submitParameters(chat.getState().parameterForm!.id, { title: 'Entry', count: 1 });
  expect(transport).toHaveBeenCalledTimes(1); expect(run).toHaveBeenCalledTimes(1); off();
  const reset = chat.subscribeEvents((event) => { if (event.type === 'activity' && event.activity === 'preparing') chat.reset(); });
  await chat.send('cancelled by reset'); expect(transport).toHaveBeenCalledTimes(1); expect(chat.getState().items).toEqual([]);
  reset(); client.destroy();
});
it('honors cancellation from an action event immediately after confirmation', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('save')]), local: true }) });
  client.registerOperation('save', run, { description: 'Save', confirm: true }); const chat = createChatController(client);
  const off = chat.subscribeEvents((event) => {
    if (event.type !== 'action') return;
    if (event.item.status === 'awaiting_confirm') chat.confirm(event.item.id, true);
    if (event.item.status === 'running') chat.cancel();
  });
  await chat.send('save'); expect(run).not.toHaveBeenCalled(); expect(chat.getState()).toMatchObject({ busy: false, activity: null });
  off(); client.destroy();
});

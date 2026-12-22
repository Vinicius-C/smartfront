// @vitest-environment jsdom
import { createSSRApp, defineComponent, h, inject, ref, nextTick } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { createPinia, defineStore } from 'pinia';
import { mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { SmartClient, defineSmartModule } from '../packages/core/src';
import { Smartfront, SmartChatPanel, useSmartOperation, useSmartContext, useSmartfrontState, useSmartfrontClient } from '../packages/vue/src';
import { action, answer, until } from './helpers';
import { formModule, formResponse } from './form-fixture';
import { debugRounds } from './diagnostics';
import { BoardView } from '../demo/kanban-vue/src/BoardView';
import { TaskEditor } from '../demo/kanban-vue/src/TaskEditor';
import { seedBoard } from '../demo/demo-shared/board';
import { App as KanbanApp } from '../demo/kanban-vue/src/App';
import { useBoard as useKanbanBoard } from '../demo/kanban-vue/src/store';
it('lets Vue operations append answers/data through execution chat without extra requests', async () => {
  const transport = vi.fn(async () => ({ ...answer([action('inspect')]), local: true })); const client = new SmartClient({ endpoint: '/', transport });
  const Probe = defineComponent({ setup() {
    useSmartOperation('inspect', (_args, _from, execution) => {
      execution?.chat.appendAnswer('From Vue', { data: { count: 3 } }); execution?.chat.provideData('selected', { count: 3 });
    }, { description: 'Inspect', params: {} }); return () => h(SmartChatPanel);
  } });
  const view = mount(Probe, { global: { plugins: [[Smartfront, { client }]] } }); await client.send('inspect'); await nextTick();
  expect(view.text()).toContain('From Vue'); expect(view.text()).toContain('"count": 3'); expect(client.getState().conversationData.selected).toEqual({ count: 3 });
  expect(transport).toHaveBeenCalledTimes(1); view.unmount(); client.destroy();
});
it('passes calledBySmartFront through Vue operation registration', async () => {
  const received = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('origin', { count: 3 })]), local: true }) });
  const Probe = defineComponent({ setup() {
    useSmartOperation('origin', ({ count }, calledBySmartFront = false) => received(count, calledBySmartFront), { description: 'Origin', params: { count: { type: 'integer' } } });
    return () => null;
  } });
  const wrapper = mount(Probe, { global: { plugins: [[Smartfront, { client }]] } }); await client.send('origin');
  expect(received).toHaveBeenCalledExactlyOnceWith(3, true); wrapper.unmount(); client.destroy();
});
it('renders typed parameter controls and submits their values without another request', async () => {
  const run = vi.fn(() => ({ saved: true })); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport });
  const wrapper = mount(SmartChatPanel, { global: { plugins: [[Smartfront, { client }]] } }); await client.send('create'); await nextTick();
  const form = wrapper.find('form[aria-label="Parameters for create"]');
  expect(form.find<HTMLInputElement>('[name="title"]').element.required).toBe(true);
  expect(form.find<HTMLInputElement>('[name="count"]').element.step).toBe('1'); expect(form.find<HTMLInputElement>('[name="cost"]').element.required).toBe(false);
  expect(form.find<HTMLInputElement>('[name="date"]').element.type).toBe('date'); expect(form.find('[name="notes"]').element.tagName).toBe('TEXTAREA');
  await form.find('[name="title"]').setValue('From Vue'); await form.find('[name="count"]').setValue('4');
  await form.find('[name="approved"]').setValue('false'); await form.find('[name="tags"]').setValue('a\nb'); await form.find('[name="enabled"]').setValue(true);
  await form.find('[name="ids"]').setValue(['A', 'B']); await form.trigger('submit'); await until(() => !client.getState().busy); await nextTick();
  expect(run).toHaveBeenCalledWith({ title: 'From Vue', count: 4, column: 'todo', approved: false, tags: ['a', 'b'], enabled: true, ids: ['A', 'B'] }, true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(transport).toHaveBeenCalledTimes(1); expect(wrapper.text()).toContain('"saved": true'); wrapper.unmount(); client.destroy();
});
it('runs declarative operations in the actual Vue Kanban without changing its Pinia store', async () => {
  const pinia = createPinia(); const store = useKanbanBoard(pinia); store.change(seedBoard);
  const client = new SmartClient({ endpoint: '/', transport: async () => answer([action('moveTask', { taskId: 'T-4', column: 'done' })]) });
  const wrapper = mount(KanbanApp, { global: { plugins: [pinia, [Smartfront, { client }]] } });
  await client.send('Move T-4 to done'); await nextTick(); expect(store.tasks.find((task) => task.id === 'T-4')?.column).toBe('done');
  expect((wrapper.find('[aria-label="Move T-4"]').element as HTMLSelectElement).value).toBe('done');
  wrapper.unmount(); expect(client.registry.getAvailableOperations()).toEqual([]); client.destroy();
});
it('resolves Pinia and Vue injection in module factories and cleans external registrations', async () => {
  const useCounter = defineStore('module-counter', { state: () => ({ count: 0 }), actions: { increment() { this.count++; } } });
  const pinia = createPinia(); const client = new SmartClient({ endpoint: '/', transport: async () => answer([action('increment')]) });
  const modules = [() => {
    expect(inject('dependency')).toBe('provided'); const store = useCounter();
    return defineSmartModule({ name: 'pinia', actions: { increment: { description: 'Increment', execute: () => store.increment() } }, contexts: { counter: { get: () => ({ count: store.count }) } } });
  }];
  const wrapper = mount(SmartChatPanel, { global: { provide: { dependency: 'provided' }, plugins: [pinia, [Smartfront, { client, modules }]] } });
  await client.send('increment'); expect(useCounter(pinia).count).toBe(1); useCounter(pinia).count = 4;
  expect(client.registry.snapshotContext()).toEqual({ counter: { count: 4 } }); wrapper.unmount(); expect(client.registry.getAvailableOperations()).toEqual([]);
  await client.send('alive'); client.destroy();
});
it('creates isolated Pinia module instances for SSR', async () => {
  const useCounter = defineStore('ssr-counter', { state: () => ({ count: 0 }) }); const clients: SmartClient[] = [];
  const Probe = defineComponent({ setup() { clients.push(useSmartfrontClient()); return () => h(SmartChatPanel); } });
  const render = async (count: number) => {
    const app = createSSRApp(Probe); const pinia = createPinia(); app.use(pinia); useCounter(pinia).count = count;
    app.use(Smartfront, { endpoint: '/', modules: [() => { const store = useCounter(); return defineSmartModule({ name: 'counter', contexts: { counter: { get: () => ({ count: store.count }) } } }); }] });
    return renderToString(app);
  };
  expect(await render(1)).toContain('Conversation'); expect(await render(9)).toContain('Conversation');
  expect(clients[0].registry.snapshotContext()).toEqual({ counter: { count: 1 } }); expect(clients[1].registry.snapshotContext()).toEqual({ counter: { count: 9 } });
  clients.forEach((client) => client.destroy());
});
it('initializes Vue injection, subscriptions, reactive getters and cleanup', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('increment')]) }); const count = ref(1);
  const App = defineComponent({ setup() {
    useSmartOperation('increment', () => { count.value++; }, { description: 'Increment' }); useSmartContext('count', () => count.value);
    const state = useSmartfrontState(); return () => h('span', state.value.busy ? 'busy' : String(count.value));
  } });
  const wrapper = mount(App, { global: { plugins: [[Smartfront, { client }]] } });
  await client.send('increment'); await nextTick(); expect(wrapper.text()).toBe('2'); expect(client.registry.snapshotContext()).toEqual({ count: 2 });
  wrapper.unmount(); expect(client.registry.getAvailableOperations()).toEqual([]); expect(client.registry.snapshotContext()).toEqual({}); client.destroy();
});
it('works with Pinia without exposing private store fields', async () => {
  const useStore = defineStore('vue-test', () => ({ count: ref(1), secret: ref('private') })); const client = new SmartClient({ endpoint: '/chat' });
  const App = defineComponent({ setup() { const store = useStore(); useSmartContext('counter', () => ({ count: store.count })); store.count = 3; return () => h(SmartChatPanel, { voice: true }); } });
  const wrapper = mount(App, { global: { plugins: [createPinia(), [Smartfront, { client }]] } });
  expect(client.registry.snapshotContext()).toEqual({ counter: { count: 3 } }); expect(wrapper.find('[aria-label="Voice input"]').attributes('disabled')).toBeDefined(); wrapper.unmount(); client.destroy();
});
it('renders previews, dangerous confirmations and core-controlled execution', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('delete')]) }); const run = vi.fn();
  client.registerOperation('delete', run, { description: 'Delete', danger: { word: 'delete', wait: 0 }, preview: () => 'Delete T-1' });
  const wrapper = mount(SmartChatPanel, { global: { plugins: [[Smartfront, { client }]] } }); const pending = client.send('delete');
  await until(() => client.getState().items.some((item) => item.kind === 'action')); await nextTick();
  expect(wrapper.find('[role="alertdialog"]').text()).toContain('Delete T-1');
  await wrapper.find('[role="alertdialog"] input').setValue('delete'); await wrapper.find('[role="alertdialog"]').trigger('submit'); await pending;
  expect(run).toHaveBeenCalledTimes(1); wrapper.unmount(); client.destroy();
});
it('provides normal confirm/cancel buttons and standalone chat', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: vi.fn().mockResolvedValueOnce(answer([action('confirm')])).mockResolvedValue(answer()) }); const run = vi.fn();
  client.registerOperation('confirm', run, { description: 'Confirm', confirm: true });
  const wrapper = mount(SmartChatPanel, { global: { plugins: [[Smartfront, { client }]] } }); const pending = client.send('confirm');
  await until(() => client.getState().items.some((item) => item.kind === 'action')); await nextTick();
  const cancel = wrapper.findAll('button').find((button) => button.text() === 'Cancel')!; await cancel.trigger('click'); await pending; expect(run).not.toHaveBeenCalled(); wrapper.unmount(); client.destroy();
  const standalone = mount(SmartChatPanel, { props: { endpoint: '/chat' } }); expect(standalone.find('textarea').exists()).toBe(true); standalone.unmount();
});
it('inspects every diagnostic round from a direct-operation chip and closes with Escape', async () => {
  const transport = vi.fn().mockResolvedValueOnce({ ...answer([action('query')], ''), debug: debugRounds[0] }).mockResolvedValue({ ...answer([action('move', {}, 'a2')], ''), debug: debugRounds[1] });
  const client = new SmartClient({ endpoint: '/chat', transport }); client.registerOperation('query', () => ({ id: 'T-4' }), { description: 'Query' }); client.registerOperation('move', () => {}, { description: 'Move' });
  const wrapper = mount(SmartChatPanel, { props: { showDebug: true }, global: { plugins: [[Smartfront, { client }]] } }); await client.send('find and move'); await nextTick();
  await wrapper.find('button[title="Router request & response"]').trigger('click'); const dialog = () => wrapper.find('[aria-label="Request inspector"]');
  expect(dialog().text()).toContain('Jev intent request'); expect(dialog().text()).toContain('user: hello');
  const button = (label: string) => dialog().findAll('button').find((entry) => entry.text() === label)!;
  await button('LLM').trigger('click'); expect(dialog().text()).toContain('SYSTEM schema'); expect(dialog().text()).toContain('Attempt 2'); expect(dialog().text()).toContain('Validation failed'); expect(dialog().find('img').exists()).toBe(false);
  await button('Round 2').trigger('click'); expect(dialog().text()).toContain('No LLM call'); await button('Router · Jev').trigger('click'); expect(dialog().text()).toContain('Jev parameter response');
  await button('Response').trigger('click'); expect(dialog().text()).toContain('T-4'); await dialog().trigger('keydown', { key: 'Escape' }); expect(dialog().exists()).toBe(false);
  wrapper.unmount(); client.destroy();
});
it('keeps request diagnostics hidden when showDebug is disabled', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => ({ ...answer(), debug: debugRounds[0] }) }); const wrapper = mount(SmartChatPanel, { global: { plugins: [[Smartfront, { client }]] } });
  await client.send('hello'); await nextTick(); expect(wrapper.find('.sf-debug').exists()).toBe(false); wrapper.unmount(); client.destroy();
});
it('renders task columns, filters and accessible board controls', async () => {
  const wrapper = mount(BoardView, { props: { tasks: seedBoard().tasks } });
  expect((wrapper.find('[aria-label="Move T-1"]').element as HTMLSelectElement).value).toBe('doing');
  await wrapper.find('[aria-label="Move T-1"]').setValue('done'); expect(wrapper.emitted('move')).toEqual([[{ id: 'T-1', column: 'done' }]]);
  await wrapper.find('[aria-label="Edit T-4"]').trigger('click'); expect(wrapper.emitted('edit')![0][0]).toMatchObject({ id: 'T-4' });
  await wrapper.setProps({ search: 'login' }); expect(wrapper.findAll('.card')).toHaveLength(1); expect(wrapper.text()).toContain('T-4'); wrapper.unmount();
});
it('edits full task details and emits the draft without mutating a task', async () => {
  const task = seedBoard().tasks[0]; const wrapper = mount(TaskEditor, { props: { task } });
  expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('doing'); await wrapper.find('input').setValue('Updated title');
  await wrapper.find('form').trigger('submit'); expect(wrapper.emitted('save')![0][0]).toMatchObject({ title: 'Updated title', column: 'doing' }); expect(task.title).not.toBe('Updated title'); wrapper.unmount();
});
it('submits suggested operations through the shared core', async () => {
  const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/chat', transport });
  client.registerOperation('move', () => {}, { description: 'Move', examples: ['Move T-4 to done'] });
  const wrapper = mount(SmartChatPanel, { global: { plugins: [[Smartfront, { client }]] } }); await wrapper.find('.sf-chip').trigger('click');
  await until(() => !client.getState().busy); expect(transport).toHaveBeenCalledTimes(1); expect(client.getState().items[0]).toMatchObject({ kind: 'user', text: 'Move T-4 to done' }); wrapper.unmount(); client.destroy();
});

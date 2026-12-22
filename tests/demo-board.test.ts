import { expect, it } from 'vitest';
import { SmartClient } from '../packages/core/src';
import { seedBoard, draft, putTask, moveTask, visibleTasks, registerBoardAI } from '../demo/demo-shared/board';
import { action, answer } from './helpers';
import { createBoardModule } from '../demo/demo-shared/smartfront/kanban.smartfront';
import reactKanban from '../demo/kanban-react/src/smartfront/kanban.smartfront';
import { board as reactBoard } from '../demo/kanban-react/src/board/store';
it('supports task creation/editing/moving and visual search without replacing the native store', () => {
  let state = seedBoard(); state = putTask(state, { ...draft(), title: 'New task', priority: 'high', tags: 'sdk, frontend' });
  expect(state.tasks.at(-1)).toMatchObject({ id: 'T-6', tags: ['sdk', 'frontend'] }); expect(state.nextId).toBe(7);
  state = putTask(state, { ...draft(state.tasks.at(-1)), title: 'Updated task' }, 'T-6'); state = moveTask(state, 'T-6', 'done'); expect(state.tasks.at(-1)?.column).toBe('done'); expect(visibleTasks(state.tasks, 'frontend', 'high')).toHaveLength(1);
  expect(() => putTask(state, { ...draft(), title: ' ' })).toThrow('title'); expect(() => moveTask(state, 'missing', 'done')).toThrow('not found');
});
it('shares operation metadata and strict hidden context across both demos with cleanup', async () => {
  let state = seedBoard(); const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('moveTask', { taskId: 'T-4', column: 'done' })]) });
  const off = registerBoardAI(client, { state: () => state, change: (transform) => { state = transform(state); }, showBoard: () => {}, showList: () => {} });
  expect(JSON.stringify(client.registry.snapshotContext())).not.toContain('Fix login'); await client.send('Move T-4 to done'); expect(state.tasks.find((task) => task.id === 'T-4')?.column).toBe('done'); off(); expect(client.registry.getAvailableOperations()).toEqual([]); client.destroy();
});
it('binds the declarative shared Kanban factory to an existing application port', async () => {
  let state = seedBoard(); const showBoard = { value: '' }; let listed = 0;
  const module = createBoardModule({ state: () => state, change: (transform) => { state = transform(state); },
    showBoard: (search) => { showBoard.value = search; }, showList: (tasks) => { listed = tasks.length; } });
  const client = new SmartClient({ endpoint: '/', modules: [module], transport: async () => answer([
    action('moveTask', { taskId: 'T-4', column: 'done' }), action('showBoard', { search: 'login' }, 'a2'), action('listTasks', {}, 'a3'),
  ]) });
  expect(JSON.stringify(client.registry.snapshotContext())).not.toContain('Fix login');
  await client.send('Move T-4 to done, open the board for login and list all tasks');
  expect(state.tasks.find((task) => task.id === 'T-4')?.column).toBe('done'); expect(showBoard.value).toBe('login'); expect(listed).toBe(5);
  client.destroy(); expect(client.registry.snapshotContext()).toEqual({});
});
it('uses the original React board unchanged through its declarative module', async () => {
  reactBoard.reset(); const client = new SmartClient({ endpoint: '/', modules: [reactKanban], transport: async () => answer([
    action('createTask', { title: 'Review PR' }), action('moveTask', { taskId: 'T-4', column: 'done' }, 'a2'),
  ]) });
  await client.send('Create Review PR and move T-4 to done');
  expect(reactBoard.getState().tasks).toHaveLength(6); expect(reactBoard.find('T-4').column).toBe('done');
  expect(reactBoard.find('T-6').title).toBe('Review PR'); client.destroy(); reactBoard.reset();
});

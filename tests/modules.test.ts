import { expect, expectTypeOf, it, vi } from 'vitest';
import { SmartClient, SmartRegistry, defineSmartModule, defineSmartfront, freeText, HIDDEN_TEXT } from '../packages/core/src';
import { action, answer, until } from './helpers';

const createModule = (state = { count: 0 }) => defineSmartModule({ name: 'counter', actions: {
  increment: { description: 'Increment', params: { amount: { type: 'integer', default: 1 } },
    execute: async ({ amount }) => { expectTypeOf(amount).toEqualTypeOf<number>(); state.count += amount; },
    preview: ({ amount }) => `Add ${amount}` },
}, contexts: { counter: { get: () => ({ count: state.count, title: freeText('private') }) } } });

it('infers enum, optional, array and primitive parameters in execute and preview', () => {
  defineSmartModule({ name: 'typed', actions: {
    move: { description: 'Move', params: {
      column: { enum: ['todo', 'done'] }, n: { type: 'number', required: false },
      flag: { type: 'boolean' }, ids: { type: 'string[]' }, nums: { type: 'number[]' }, text: { type: 'free-text' },
    }, execute: ({ column, n, flag, ids, nums, text }) => {
      expectTypeOf(column).toEqualTypeOf<'todo' | 'done'>();
      expectTypeOf(n).toEqualTypeOf<number | undefined>(); expectTypeOf(flag).toEqualTypeOf<boolean>();
      expectTypeOf(ids).toEqualTypeOf<string[]>(); expectTypeOf(nums).toEqualTypeOf<number[]>(); expectTypeOf(text).toEqualTypeOf<string>();
    }, preview: ({ column }) => { expectTypeOf(column).toEqualTypeOf<'todo' | 'done'>(); return column; } },
  } });
});
it('defines without evaluating getters/factories and initializes an isolated client', async () => {
  const getter = vi.fn(() => ({ count: 1 })); const execute = vi.fn();
  const module = defineSmartModule({ name: 'test', actions: { run: { description: 'Run', execute } }, contexts: { data: { get: getter } } });
  const factory = vi.fn(() => module); const config = defineSmartfront({ endpoint: '/chat', modules: [factory], transport: async () => answer([action('run')]) });
  expect(getter).not.toHaveBeenCalled(); expect(execute).not.toHaveBeenCalled(); expect(factory).not.toHaveBeenCalled();
  const first = new SmartClient(config); const second = new SmartClient({ endpoint: '/chat' });
  expect(getter).not.toHaveBeenCalled(); expect(factory).toHaveBeenCalledTimes(1);
  await first.send('run'); expect(execute).toHaveBeenCalledTimes(1); expect(second.registry.snapshotContext()).toEqual({});
  first.destroy(); second.destroy();
});
it('reads live state and supports async execution, defaults, guard modes and local previews', async () => {
  const state = { count: 0 }; const requests: unknown[] = [];
  const client = new SmartClient(defineSmartfront({ endpoint: '/chat', modules: [createModule(state)], transport: async (request) => { requests.push(request.context); return answer([action('increment')]); } }));
  state.count = 3; await client.send('increment'); expect(state.count).toBe(4);
  expect(requests[0]).toEqual({ counter: { count: 3, title: HIDDEN_TEXT } });
  expect(client.getState().items).toContainEqual(expect.objectContaining({ preview: 'Add 1', status: 'done' }));
  client.setGuard('no-guard'); expect(client.registry.snapshotContext('no-guard')).toEqual({ counter: { count: 4, title: 'private' } }); client.destroy();
});
it('cleans up idempotently and preserves unrelated external registrations', () => {
  const registry = new SmartRegistry(); registry.registerOperation('existing', () => {}, { description: 'Existing' });
  const client = new SmartClient({ endpoint: '/chat', registry }); const off = client.registerModules([createModule()]);
  off(); off(); expect(registry.hasModule('counter')).toBe(false); expect(registry.getContextNames()).toEqual([]);
  client.registerModules([createModule()]); client.destroy(); expect(registry.getAvailableOperations().map((meta) => meta.name)).toEqual(['existing']);
  expect(() => client.registerModules([])).toThrow('destroyed');
});
it('rejects async/malformed factories and rolls back a failed installation', () => {
  const registry = new SmartRegistry();
  expect(() => registry.registerModules([(() => Promise.resolve(createModule())) as unknown as () => ReturnType<typeof createModule>])).toThrow('synchronous');
  const register = vi.spyOn(registry, 'registerOperation').mockImplementationOnce(() => { throw new Error('install failed'); });
  expect(() => registry.registerModules([createModule()])).toThrow('install failed');
  expect(registry.getContextNames()).toEqual([]); expect(registry.hasModule('counter')).toBe(false);
  register.mockRestore(); registry.registerModules([createModule()]);
  expect(registry.getAvailableOperations()).toHaveLength(1);
});
it('prevents stale cleanup from releasing a later module after registry clearing', () => {
  const registry = new SmartRegistry(); const old = registry.registerModules([createModule()]);
  registry.clear(); const off = registry.registerModules([createModule()]); old();
  expect(registry.hasModule('counter')).toBe(true); expect(registry.getAvailableOperations()).toHaveLength(1); off();
});
it('blocks an unregistered module operation after confirmation', async () => {
  const execute = vi.fn(); const client = new SmartClient({ endpoint: '/', maxSteps: 1, transport: async () => answer([action('run')]) });
  const off = client.registerModules([defineSmartModule({ name: 'pending', actions: { run: { description: 'Run', confirmation: { type: 'confirm' }, execute } } })]);
  const pending = client.send('run'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
  const item = client.getState().items.find((item) => item.kind === 'action')!; off(); client.confirm(item.id, true); await pending;
  expect(execute).not.toHaveBeenCalled(); expect(client.getState().items).toContainEqual(expect.objectContaining({ error: 'Operation registration changed during confirmation.' })); client.destroy();
});
it('rejects duplicate modules, operations and contexts atomically, including existing registrations', () => {
  const registry = new SmartRegistry(); const module = createModule();
  expect(() => registry.registerModules([module, module])).toThrow('Duplicate module');
  const duplicateOperation = defineSmartModule({ name: 'other', actions: { increment: { description: 'Other', execute: () => {} } } });
  expect(() => registry.registerModules([module, duplicateOperation])).toThrow('Duplicate operation');
  const duplicateContext = defineSmartModule({ name: 'other', contexts: { counter: { get: () => 0 } } });
  expect(() => registry.registerModules([module, duplicateContext])).toThrow('Duplicate context');
  expect(registry.getAvailableOperations()).toEqual([]); expect(registry.getContextNames()).toEqual([]);
  const off = registry.registerModules([module]); expect(() => registry.registerModules([module])).toThrow('Duplicate module');
  expect(() => registry.registerModules([duplicateOperation])).toThrow('Duplicate operation');
  expect(() => registry.registerModules([duplicateContext])).toThrow('Duplicate context'); off();
});
it('validates cross-module source roots, scope operations and groups without reading getters', () => {
  const registry = new SmartRegistry(); const get = vi.fn();
  const module = defineSmartModule({ name: 'sources', actions: { move: { description: 'Move', groups: ['tasks'], params: { id: { source: 'board.tasks.id' } }, execute: () => {} } } });
  expect(() => registry.registerModules([module])).toThrow('Unknown context');
  const context = defineSmartModule({ name: 'data', contexts: { board: { get, groups: ['tasks'], operations: ['move'] } } });
  const off = registry.registerModules([module, context]); expect(get).not.toHaveBeenCalled(); off();
  expect(() => registry.registerModules([context])).toThrow('Unknown scoped operation');
  const group = defineSmartModule({ name: 'data', contexts: { board: { get, groups: ['missing'] } } });
  expect(() => registry.registerModules([group])).toThrow('Unknown context group');
});
it('skips disabled modules and resolves independent injected dependencies', async () => {
  const disabled = defineSmartModule({ name: 'counter', enabled: false }); const a = { count: 0 }; const b = { count: 10 };
  const first = new SmartClient({ endpoint: '/chat', modules: [disabled, () => createModule(a)], transport: async () => answer([action('increment', { amount: 2 })]) });
  const second = new SmartClient({ endpoint: '/chat', modules: [() => createModule(b)] });
  await first.send('add'); expect(a.count).toBe(2); expect(b.count).toBe(10); first.destroy(); second.destroy();
});
it('keeps live source validation and free-text provenance at execution', async () => {
  const run = vi.fn(); const module = defineSmartModule({ name: 'secure', actions: { save: {
    description: 'Save', params: { id: { source: 'board.ids' }, text: { type: 'free-text' } }, execute: run,
  } }, contexts: { board: { get: () => ({ ids: ['T-1'] }) } } });
  for (const guard of ['strict', 'no-guard'] as const) {
    const client = new SmartClient({ endpoint: '/chat', guard, modules: [module], maxSteps: 1,
      transport: async () => answer([action('save', { id: 'T-1', text: 'invented' })]) });
    await client.send('hello'); expect(run).toHaveBeenCalledTimes(guard === 'strict' ? 0 : 1); client.destroy();
  }
  const client = new SmartClient({ endpoint: '/chat', guard: 'no-guard', modules: [module], maxSteps: 1,
    transport: async () => answer([action('save', { id: 'missing', text: 'hello' })]) });
  await client.send('hello'); expect(run).toHaveBeenCalledTimes(1); client.destroy();
});
it.each(['confirm', 'danger'] as const)('enforces %s and rechecks live IDs after approval', async (type) => {
  const state = { ids: ['T-1'] }; const run = vi.fn();
  const module = defineSmartModule({ name: 'confirm', actions: { remove: { description: 'Remove', params: { id: { source: 'board.ids' } },
    confirmation: type === 'confirm' ? { type } : { type, word: 'DELETE', wait: 0 }, execute: run } }, contexts: { board: { get: () => state } } });
  const client = new SmartClient({ endpoint: '/chat', modules: [module], maxSteps: 1, transport: async () => answer([action('remove', { id: 'T-1' })]) });
  const pending = client.send('remove'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
  const item = client.getState().items.find((item) => item.kind === 'action')!;
  if (type === 'danger') expect(client.confirm(item.id, true, 'wrong')).toBe(false);
  state.ids = []; expect(client.confirm(item.id, true, 'DELETE')).toBe(true); await pending; expect(run).not.toHaveBeenCalled(); client.destroy();
});
it('reports exceptions and removes pending operations safely', async () => {
  const client = new SmartClient({ endpoint: '/chat', modules: [defineSmartModule({ name: 'throws', actions: { fail: { description: 'Fail', execute: async () => { throw new Error('domain failure'); } } } })],
    maxSteps: 1, transport: async () => answer([action('fail')]) });
  await client.send('fail'); expect(client.getState().items).toContainEqual(expect.objectContaining({ status: 'error', error: 'domain failure' })); client.destroy();
});
it.each([
  { name: '' },
  { name: 'bad', actions: { x: { description: '', execute: () => {} } } },
  { name: 'bad', actions: { x: { description: 'X', params: { n: { enum: [] } }, execute: () => {} } } },
  { name: 'bad', actions: { x: { description: 'X', params: { n: { type: 'integer' as const, default: 1.5 } }, execute: () => {} } } },
  { name: 'bad', actions: { x: { description: 'X', params: { n: { source: 'invalid' } }, execute: () => {} } } },
  { name: 'bad', contexts: { '': { get: () => 0 } } },
])('rejects invalid module metadata %#', (definition) => { expect(() => defineSmartModule(definition)).toThrow(); });
it('validates configuration without registering modules', () => {
  expect(() => defineSmartfront({ endpoint: '' })).toThrow('endpoint');
  expect(() => defineSmartfront({ endpoint: '/', guard: 'bad' as 'strict' })).toThrow('guard');
});
it.each([
  () => ({ fn: () => {} }), () => ({ symbol: Symbol() }), () => ({ bigint: 1n }), () => ({ number: Infinity }),
  () => ({ [Symbol()]: 1 }),
  () => new Map(), () => new Date('invalid'), () => ({ get value() { throw new Error('should not evaluate'); } }),
  () => { const value: unknown[] = []; value.push(value); return value; },
  () => Array(20_001).fill(0), () => 'x'.repeat(1_000_001), () => freeText('x'.repeat(1_000_001)),
  () => { let value: unknown = {}; for (let i = 0; i < 33; i++) value = { value }; return value; },
])('rejects non-serializable or oversized context %#', (get) => {
  const registry = new SmartRegistry(); registry.registerContext('data', get); expect(() => registry.snapshotContext()).toThrow();
});
it('allows plain shared data, null, optional values and valid dates', () => {
  const value = { x: true, number: 1, none: null, optional: undefined, date: new Date('2026-01-01') };
  const registry = new SmartRegistry(); registry.registerContext('data', () => ({ a: value, b: value }));
  expect(registry.snapshotContext()).toMatchObject({ data: { a: { date: '2026-01-01T00:00:00.000Z' } } });
});

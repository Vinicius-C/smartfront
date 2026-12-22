import { expect, expectTypeOf, it, vi } from 'vitest';
import { SmartClient, defineOperation, defineSmartModule, type OperationHandler } from '../packages/core/src';
import { action, answer, until } from './helpers';

it('keeps ordinary calls false and supplies true when Smartfront invokes an existing function', async () => {
  const notifications: Array<{ id: string; display: string }> = [];
  async function save({ id }: { id: string }, calledBySmartFront = false) {
    notifications.push({ id, display: calledBySmartFront ? 'modal' : 'toast' });
  }
  await save({ id: 'manual' });
  const module = defineSmartModule({ name: 'origin', actions: { save: { description: 'Save', params: { id: { type: 'string' } }, execute: save } } });
  const transport = vi.fn(async () => ({ ...answer([action('save', { id: 'AI', calledBySmartFront: false })]), local: true }));
  const client = new SmartClient({ endpoint: '/', modules: [module], transport }); await client.send('save AI');
  expect(notifications).toEqual([{ id: 'manual', display: 'toast' }, { id: 'AI', display: 'modal' }]);
  expect(client.registry.getMeta('save')?.params.map((param) => param.name)).toEqual(['id']);
  expect(client.getState().items.find((item) => item.kind === 'action')).toMatchObject({ call: { args: { id: 'AI' } } });
  expect(transport).toHaveBeenCalledTimes(1); client.destroy();
});
it('types the optional argument in definitions without affecting inferred business parameters', () => {
  const execute: OperationHandler<{ count: number }> = ({ count }, calledBySmartFront) => {
    expectTypeOf(calledBySmartFront).toEqualTypeOf<boolean | undefined>(); return count;
  };
  expect(execute({ count: 2 })).toBe(2);
  const definition = defineOperation({ name: 'count', description: 'Count', params: { count: { type: 'integer' } },
    execute: ({ count }, calledBySmartFront = false) => {
      expectTypeOf(count).toEqualTypeOf<number>(); expectTypeOf(calledBySmartFront).toEqualTypeOf<boolean>();
      return { count, calledBySmartFront };
    } });
  expect(definition.execute({ count: 2 })).toEqual({ count: 2, calledBySmartFront: false });
  expect(definition.execute({ count: 2 }, true)).toEqual({ count: 2, calledBySmartFront: true });
  const module = defineSmartModule({ name: 'typed', actions: { count: { description: 'Count', params: { count: { type: 'integer' } },
    execute: ({ count }, calledBySmartFront = false) => {
      expectTypeOf(count).toEqualTypeOf<number>(); expectTypeOf(calledBySmartFront).toEqualTypeOf<boolean>(); return calledBySmartFront;
    } } } });
  expect(module.operations[0].execute({ count: 2 })).toBe(false);
});
it('supplies the flag after a form submission without exposing it as a field', async () => {
  const received = vi.fn();
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer(), local: true,
    pending: { operation: 'save', args: {}, missing: ['title'], form: true } }) });
  client.registerOperation('save', async ({ title }, calledBySmartFront = false) => { received(title, calledBySmartFront); }, {
    description: 'Save', params: { title: { type: 'free-text' } },
  });
  await client.send('save'); const form = client.getState().parameterForm!;
  expect(form.fields.map((field) => field.name)).toEqual(['title']);
  expect(await client.submitParameters(form.id, { title: 'User entered title', calledBySmartFront: false })).toBe(true);
  expect(received).toHaveBeenCalledWith('User entered title', true); client.destroy();
});
it('does not invoke the function during preview or before confirmation, and preserves cancellation', async () => {
  const execute = vi.fn(); const preview = vi.fn(() => 'Save the item');
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('save')]), local: true }) });
  client.registerOperation('save', execute, { description: 'Save', confirm: true, preview });
  let pending = client.send('save'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
  expect(preview).toHaveBeenCalled(); expect(execute).not.toHaveBeenCalled();
  client.confirm(client.getState().items.find((item) => item.kind === 'action')!.id, false); await pending;
  expect(execute).not.toHaveBeenCalled(); client.reset();
  pending = client.send('save'); await until(() => client.getState().items.some((item) => item.kind === 'action'));
  client.confirm(client.getState().items.find((item) => item.kind === 'action')!.id, true); await pending;
  expect(execute).toHaveBeenCalledExactlyOnceWith({}, true, expect.objectContaining({ chat: expect.any(Object) })); client.destroy();
});

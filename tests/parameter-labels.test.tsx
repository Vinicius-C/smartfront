// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SmartClient, freeText, HIDDEN_TEXT, normalizeOperation, parameterFields, redact, resolveSource, type ChatRequest } from '../packages/core/src';
import { SmartChatPanel, SmartfrontProvider } from '../packages/react/src';
import { answer, until } from './helpers';

afterEach(cleanup);

it('shows task titles in the select, submits IDs and keeps local labels out of strict requests', async () => {
  const title = 'Fix <b>login</b> & checkout';
  const run = vi.fn();
  const transport = vi.fn(async (_req: ChatRequest) => ({ ...answer(), local: true,
    pending: { operation: 'move', args: {}, missing: ['taskId', 'column'], form: true } }));
  const client = new SmartClient({ endpoint: '/', transport });
  client.registerContext('board', () => ({ tasks: [{ id: 'T-1', title: freeText(title), column: 'todo' }] }));
  client.registerOperation('move', run, { description: 'Move task', params: {
    taskId: { source: 'board.tasks.id' }, column: { enum: ['in_progress', 'done'] },
  } });
  const view = render(<SmartfrontProvider client={client}><SmartChatPanel /></SmartfrontProvider>);
  await act(() => client.send('move a task'));
  const taskOption = screen.getByRole('option', { name: title }) as HTMLOptionElement;
  expect(taskOption.value).toBe('T-1'); expect(taskOption.querySelector('b')).toBeNull();
  expect(screen.getByRole('option', { name: 'In progress' })).toBeTruthy();
  const form = screen.getByRole('form', { name: 'Parameters for move' });
  fireEvent.change(form.querySelector('[name="taskId"]')!, { target: { value: 'T-1' } });
  fireEvent.change(form.querySelector('[name="column"]')!, { target: { value: 'in_progress' } });
  await act(async () => { fireEvent.submit(form); await until(() => !client.getState().busy); });
  expect(run).toHaveBeenCalledWith({ taskId: 'T-1', column: 'in_progress' }, true, expect.anything());
  await act(() => client.send('move another task'));
  expect(transport).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(transport.mock.calls)).not.toContain(title);
  expect(transport.mock.calls[0][0].context).toEqual({ board: { tasks: [{ id: 'T-1', title: HIDDEN_TEXT, column: 'todo' }] } });
  view.unmount(); client.destroy();
});

it('uses names across source selects and distinguishes duplicate names while preserving allowed values', () => {
  const context = { data: { items: [
    { id: 1, name: freeText('Alice'), extra: 'technical' },
    { id: 2, title: freeText('Same title') }, { id: 3, title: freeText('Same title') },
    { id: 4, label: '  Friendly label  ', name: 'Other name' }, { id: 5, displayName: 'Display name' },
    { id: 6, fullName: 'Full name' }, { id: 7, title: '   ', description: 'technical' },
    { id: freeText('private-id'), title: 'Must stay unavailable' },
  ] } };
  const meta = normalizeOperation('select', { description: 'Select', params: { ids: { type: 'number[]', source: 'data.items.id' } } });
  const guarded = redact(context).value as Record<string, unknown>;
  const display = redact(context, 'no-guard').value as Record<string, unknown>;
  const fields = parameterFields(meta, guarded, display);
  expect(fields[0].input.type).toBe('select');
  expect(fields[0].options).toEqual([
    { value: 1, label: 'Alice' }, { value: 2, label: 'Same title (2)' }, { value: 3, label: 'Same title (3)' },
    { value: 4, label: 'Friendly label' }, { value: 5, label: 'Display name' }, { value: 6, label: 'Full name' }, { value: 7, label: '7' },
  ]);
  expect(parameterFields(meta, guarded)[0].options?.[0]).toEqual({ value: 1, label: '1' });
  expect(resolveSource(guarded, 'data.items.id')?.[0].label).not.toContain('Alice');
});

it('keeps primitive source IDs and numeric enum values intact and formats enum words for display', () => {
  const meta = normalizeOperation('select', { description: 'Select', params: {
    id: { source: 'data.ids' }, choice: { enum: ['inProgress', 'needs_review', 'on-hold', 'API'] },
    count: { enum: [-1, 0, 2] }, enabled: { type: 'boolean' }, absent: { source: 'missing.ids' },
  } });
  const fields = parameterFields(meta, { data: { ids: ['T-1', 'T-2'] } });
  expect(fields[0].options).toEqual([{ value: 'T-1', label: 'T-1' }, { value: 'T-2', label: 'T-2' }]);
  expect(fields[1].options).toEqual([
    { value: 'inProgress', label: 'In Progress' }, { value: 'needs_review', label: 'Needs review' },
    { value: 'on-hold', label: 'On hold' }, { value: 'API', label: 'API' },
  ]);
  expect(fields[2].options).toEqual([{ value: -1, label: '-1' }, { value: 0, label: '0' }, { value: 2, label: '2' }]);
  expect(fields[3].options).toEqual([{ value: true, label: 'Yes' }, { value: false, label: 'No' }]);
  expect(fields[4].options).toBeUndefined();
});

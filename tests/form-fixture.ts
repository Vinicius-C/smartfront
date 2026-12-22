import { defineSmartModule, type ChatResponse } from '../packages/core/src';
export const formModule = (execute: (args: Record<string, unknown>) => unknown) => defineSmartModule({ name: 'form', actions: { create: {
  description: 'Create an entry', params: {
    title: { type: 'free-text' }, count: { type: 'integer', default: 1 }, cost: { type: 'number', required: false },
    approved: { type: 'boolean', required: false }, tags: { type: 'string[]', required: false },
    column: { enum: ['todo', 'done'], default: 'todo' },
    ids: { type: 'string[]', source: 'data.ids', required: false }, enabled: { type: 'boolean', required: false, input: 'checkbox' },
    date: { type: 'string', required: false, input: 'date' }, notes: { type: 'string', required: false, input: { type: 'textarea', label: 'Notes' } },
  }, execute,
} }, contexts: { data: { get: () => ({ ids: ['A', 'B'] }) } } });
export const formResponse = (): ChatResponse => ({ protocolVersion: 1, intent: 'action', reply: 'Complete the form.', actions: [], local: true,
  pending: { operation: 'create', args: {}, missing: ['title'], form: true } });

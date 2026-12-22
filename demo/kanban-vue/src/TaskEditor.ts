import { defineComponent, h, ref, type PropType } from 'vue';
import { columns, draft, type Column, type Task, type TaskDraft } from '../../demo-shared/board';

const PRIORITY_OPTIONS = [
  { id: 'low', title: 'Low' },
  { id: 'medium', title: 'Medium' },
  { id: 'high', title: 'High' },
] as const;

function renderTextField(options: {
  label: string;
  value: string;
  type?: string;
  placeholder?: string;
  textarea?: boolean;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  return h('label', [
    options.label,
    h(options.textarea ? 'textarea' : 'input', {
      type: options.textarea ? undefined : (options.type ?? 'text'),
      rows: options.textarea ? 3 : undefined,
      value: options.value,
      placeholder: options.placeholder ?? '',
      required: options.required,
      onInput: (event: Event) => options.onChange((event.target as HTMLInputElement).value),
    }),
  ]);
}

function renderSelectField(
  label: string,
  value: string,
  options: readonly { id: string; title: string }[],
  onChange: (value: string) => void,
) {
  return h('label', [
    label,
    h(
      'select',
      {
        value,
        onChange: (event: Event) => onChange((event.target as HTMLSelectElement).value),
      },
      options.map((option) => h('option', { value: option.id }, option.title)),
    ),
  ]);
}

function renderFields(
  form: TaskDraft,
  error: string | undefined,
  update: (name: keyof TaskDraft, value: string) => void,
) {
  return h('div', { class: 'modal-fields' }, [
    renderTextField({
      label: 'Title',
      value: form.title,
      placeholder: 'What needs to get done?',
      required: true,
      onChange: (value) => update('title', value),
    }),
    renderTextField({
      label: 'Description',
      value: form.description,
      placeholder: 'Add helpful context or links…',
      textarea: true,
      onChange: (value) => update('description', value),
    }),
    h('div', { class: 'grid-2' }, [
      renderSelectField('Column', form.column, columns, (value) => update('column', value)),
      renderSelectField('Priority', form.priority, PRIORITY_OPTIONS, (value) =>
        update('priority', value),
      ),
    ]),
    h('div', { class: 'grid-2' }, [
      renderTextField({
        label: 'Assignee',
        value: form.assignee,
        placeholder: 'Name',
        onChange: (value) => update('assignee', value),
      }),
      renderTextField({
        label: 'Due date',
        value: form.dueDate,
        type: 'date',
        onChange: (value) => update('dueDate', value),
      }),
    ]),
    renderTextField({
      label: 'Tags (comma separated)',
      value: form.tags,
      placeholder: 'bug, design, frontend',
      onChange: (value) => update('tags', value),
    }),
    error ? h('p', { class: 'demo-error', role: 'alert' }, error) : null,
  ]);
}

function renderFooter(taskId: string | undefined, onDelete: (id: string) => void, onClose: () => void) {
  return h('footer', { class: 'modal-footer' }, [
    taskId
      ? h(
          'button',
          { type: 'button', class: 'btn btn-danger', onClick: () => onDelete(taskId) },
          'Delete',
        )
      : null,
    h('div', { class: 'toolbar-spacer' }),
    h('button', { type: 'button', class: 'btn btn-ghost', onClick: onClose }, 'Cancel'),
    h('button', { type: 'submit', class: 'btn btn-primary' }, 'Save task'),
  ]);
}

export const TaskEditor = defineComponent({
  props: {
    task: Object as PropType<Task>,
    column: { type: String as PropType<Column>, default: 'todo' },
    error: String,
  },
  emits: ['save', 'close', 'delete'],
  setup(props, { emit }) {
    const form = ref<TaskDraft>(draft(props.task, props.column));
    const update = (name: keyof TaskDraft, value: string) => {
      form.value = { ...form.value, [name]: value };
    };

    return () =>
      h(
        'div',
        {
          class: 'modal-backdrop',
          onMousedown: (event: MouseEvent) => {
            if (event.target === event.currentTarget) {
              emit('close');
            }
          },
        },
        h(
          'form',
          {
            class: 'modal demo-modal-body',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': props.task ? 'Edit task' : 'New task',
            onKeydown: (event: KeyboardEvent) => event.key === 'Escape' && emit('close'),
            onSubmit: (event: Event) => {
              event.preventDefault();
              emit('save', form.value);
            },
          },
          [
            h('header', { class: 'modal-header' }, [
              h('h2', props.task ? `Edit ${props.task.id}` : 'New task'),
              h(
                'button',
                {
                  class: 'icon-btn',
                  type: 'button',
                  'aria-label': 'Close task editor',
                  onClick: () => emit('close'),
                },
                '×',
              ),
            ]),
            renderFields(form.value, props.error, update),
            renderFooter(props.task?.id, (id) => emit('delete', id), () => emit('close')),
          ],
        ),
      );
  },
});

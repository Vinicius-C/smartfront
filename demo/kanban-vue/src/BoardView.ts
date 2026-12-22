import { defineComponent, h, ref, type PropType } from 'vue';
import {
  avatarColor,
  avatarInitials,
  columns,
  formatDueDate,
  overdue,
  visibleTasks,
  type Column,
  type Task,
} from '../../demo-shared/board';

const PRIORITY_OPTIONS = [
  { value: '', label: 'All priorities' },
  { value: 'high', label: 'High priority' },
  { value: 'medium', label: 'Medium priority' },
  { value: 'low', label: 'Low priority' },
];

function searchIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: 16,
      height: 16,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'aria-hidden': 'true',
    },
    [h('circle', { cx: 11, cy: 11, r: 7 }), h('path', { d: 'M20 20l-3.5-3.5' })],
  );
}

function calendarIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 16 16',
      width: 12,
      height: 12,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.5,
      'aria-hidden': 'true',
    },
    [
      h('rect', { x: 2, y: 3, width: 12, height: 11, rx: 2 }),
      h('path', { d: 'M5 1.5v3M11 1.5v3M2 6.5h12' }),
    ],
  );
}

function renderCardFooter(task: Task) {
  const isOverdue = overdue(task);
  const dueText = task.dueDate
    ? `${isOverdue ? 'Overdue · ' : ''}${formatDueDate(task.dueDate)}`
    : '';
  if (!dueText && !task.assignee) {
    return null;
  }

  return h('div', { class: 'card-footer' }, [
    dueText
      ? h('span', { class: `due${isOverdue ? ' overdue' : ''}` }, [calendarIcon(), dueText])
      : h('span'),
    task.assignee
      ? h(
          'span',
          {
            class: 'avatar',
            title: task.assignee,
            style: { background: avatarColor(task.assignee) },
          },
          avatarInitials(task.assignee),
        )
      : null,
  ]);
}

function renderCard(
  task: Task,
  onEdit: (task: Task) => void,
  onMove: (payload: { id: string; column: Column }) => void,
) {
  return h(
    'article',
    {
      key: task.id,
      class: `card priority-${task.priority}`,
      draggable: true,
      tabindex: 0,
      onDragstart: (event: DragEvent) => event.dataTransfer?.setData('text/plain', task.id),
      onKeydown: (event: KeyboardEvent) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          onEdit(task);
        }
      },
    },
    [
      h('div', { class: 'card-top' }, [
        h('span', { class: 'card-id' }, task.id),
        h('span', { class: `badge badge-${task.priority}` }, [
          h('span', { class: 'badge-dot', 'aria-hidden': 'true' }),
          task.priority,
        ]),
      ]),
      h('h3', { class: 'card-title' }, task.title),
      task.description ? h('p', { class: 'card-desc' }, task.description) : null,
      task.tags.length
        ? h(
            'div',
            { class: 'tags' },
            task.tags.map((tag) => h('span', { class: 'tag', key: tag }, `#${tag}`)),
          )
        : null,
      renderCardFooter(task),
      h('div', { class: 'demo-card-actions' }, [
        h(
          'select',
          {
            value: task.column,
            'aria-label': `Move ${task.id}`,
            onChange: (event: Event) => {
              const column = (event.target as HTMLSelectElement).value as Column;
              onMove({ id: task.id, column });
            },
          },
          columns.map((column) => h('option', { value: column.id }, column.title)),
        ),
        h(
          'button',
          { type: 'button', onClick: () => onEdit(task), 'aria-label': `Edit ${task.id}` },
          'Edit',
        ),
      ]),
    ],
  );
}

function renderHeading(tasks: Task[]) {
  const doneCount = tasks.filter((task) => task.column === 'done').length;
  const overdueCount = tasks.filter(overdue).length;

  return h('div', { class: 'board-heading' }, [
    h('div', [
      h('h1', 'Project board'),
      h('p', 'Keep the team moving. Ask the assistant to do the same work.'),
    ]),
    h('div', { class: 'board-stats' }, [
      h('span', { class: 'stat-pill' }, `${tasks.length} tasks`),
      h('span', { class: 'stat-pill stat-pill-done' }, `${doneCount} done`),
      overdueCount > 0
        ? h('span', { class: 'stat-pill stat-pill-alert' }, `${overdueCount} overdue`)
        : null,
    ]),
  ]);
}

function renderToolbar(props: {
  search: string;
  priority: string;
  onSearch: (value: string) => void;
  onPriority: (value: string) => void;
  onReset: () => void;
  onCreate: (column: Column) => void;
}) {
  return h('div', { class: 'toolbar' }, [
    h('label', { class: 'search' }, [
      searchIcon(),
      h('input', {
        value: props.search,
        placeholder: 'Search tasks, people or tags…',
        'aria-label': 'Search tasks',
        onInput: (event: Event) => props.onSearch((event.target as HTMLInputElement).value),
      }),
      props.search
        ? h(
            'button',
            {
              type: 'button',
              class: 'icon-btn',
              'aria-label': 'Clear search',
              onClick: () => props.onSearch(''),
            },
            '×',
          )
        : null,
    ]),
    h(
      'select',
      {
        value: props.priority,
        'aria-label': 'Filter priority',
        onChange: (event: Event) => props.onPriority((event.target as HTMLSelectElement).value),
      },
      PRIORITY_OPTIONS.map((option) => h('option', { value: option.value }, option.label)),
    ),
    h('span', { class: 'toolbar-spacer' }),
    h('button', { type: 'button', class: 'btn btn-ghost', onClick: props.onReset }, 'Reset demo'),
    h(
      'button',
      { type: 'button', class: 'btn btn-primary', onClick: () => props.onCreate('todo') },
      '+ New task',
    ),
  ]);
}

function renderBoardColumn(options: {
  column: (typeof columns)[number];
  items: Task[];
  isDragOver: boolean;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: (id: string) => void;
  onEdit: (task: Task) => void;
  onMove: (payload: { id: string; column: Column }) => void;
  onCreate: () => void;
}) {
  const { column, items, isDragOver } = options;
  return h(
    'section',
    {
      key: column.id,
      class: `column column-${column.id}${isDragOver ? ' drag-over' : ''}`,
      onDragover: (event: DragEvent) => {
        event.preventDefault();
        options.onDragOver();
      },
      onDragleave: (event: DragEvent) => {
        const target = event.currentTarget as HTMLElement;
        if (!target.contains(event.relatedTarget as Node | null)) {
          options.onDragLeave();
        }
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        const id = event.dataTransfer?.getData('text/plain');
        options.onDragLeave();
        if (id) {
          options.onDrop(id);
        }
      },
    },
    [
      h('header', { class: 'column-header' }, [
        h('span', { class: 'column-dot' }),
        h('h2', column.title),
        h('span', { class: 'count' }, String(items.length)),
      ]),
      h(
        'div',
        { class: 'cards' },
        items.length
          ? items.map((task) => renderCard(task, options.onEdit, options.onMove))
          : h('p', { class: 'empty-column' }, 'No tasks here'),
      ),
      h(
        'button',
        { class: 'quick-add-btn', type: 'button', onClick: options.onCreate },
        '+ Add task',
      ),
    ],
  );
}

export const BoardView = defineComponent({
  props: {
    tasks: { type: Array as PropType<Task[]>, required: true },
    search: { type: String, default: '' },
    priority: { type: String, default: '' },
  },
  emits: ['search', 'priority', 'edit', 'create', 'move', 'reset'],
  setup(props, { emit }) {
    const dragOver = ref<Column | null>(null);

    return () => {
      const filtered = visibleTasks(props.tasks, props.search, props.priority);

      return h('section', { class: 'board-page' }, [
        renderHeading(props.tasks),
        renderToolbar({
          search: props.search,
          priority: props.priority,
          onSearch: (value) => emit('search', value),
          onPriority: (value) => emit('priority', value),
          onReset: () => emit('reset'),
          onCreate: (column) => emit('create', column),
        }),
        h(
          'div',
          { class: 'columns' },
          columns.map((column) =>
            renderBoardColumn({
              column,
              items: filtered.filter((task) => task.column === column.id),
              isDragOver: dragOver.value === column.id,
              onDragOver: () => (dragOver.value = column.id),
              onDragLeave: () => (dragOver.value = null),
              onDrop: (id) => {
                if (props.tasks.some((task) => task.id === id)) {
                  emit('move', { id, column: column.id });
                }
              },
              onEdit: (task) => emit('edit', task),
              onMove: (payload) => emit('move', payload),
              onCreate: () => emit('create', column.id),
            }),
          ),
        ),
      ]);
    };
  },
});

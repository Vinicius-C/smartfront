import { defineComponent, h, ref } from 'vue';
import { SmartChatPanel, useSmartContext } from '@smartfront/vue';
import {
  columns,
  moveTask,
  putTask,
  seedBoard,
  type Column,
  type Task,
  type TaskDraft,
} from '../../demo-shared/board';
import { useBoardIntegration } from './smartfront/integration';
import { useBoard } from './store';
import { BoardView } from './BoardView';
import { TaskEditor } from './TaskEditor';

function sparkIcon() {
  return h(
    'svg',
    { viewBox: '0 0 24 24', width: 14, height: 14, fill: 'currentColor', 'aria-hidden': 'true' },
    [
      h('path', {
        d: 'M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z',
      }),
    ],
  );
}

function renderHeader(mode: 'board' | 'ai', onModeChange: (next: 'board' | 'ai') => void) {
  return h('header', { class: 'header' }, [
    h('div', { class: 'brand' }, [
      h('span', { class: 'brand-logo', 'aria-hidden': 'true' }, [h('i'), h('i'), h('i')]),
      h('span', { class: 'brand-name' }, 'Smartfront Kanban'),
      h('span', { class: 'framework-badge framework-vue' }, 'Vue + Pinia'),
    ]),
    h(
      'div',
      { class: 'header-right' },
      h('nav', { class: 'mode-switch', 'aria-label': 'View mode' }, [
        h(
          'button',
          {
            type: 'button',
            class: mode === 'board' ? 'active' : '',
            'aria-pressed': mode === 'board',
            onClick: () => onModeChange('board'),
          },
          'Board',
        ),
        h(
          'button',
          {
            type: 'button',
            class: mode === 'ai' ? 'active' : '',
            'aria-pressed': mode === 'ai',
            onClick: () => onModeChange('ai'),
          },
          [sparkIcon(), 'AI mode'],
        ),
      ]),
    ),
  ]);
}

function renderTaskList(tasks: Task[] | null, onClose: () => void) {
  if (!tasks) {
    return null;
  }

  const headers = ['ID', 'Task', 'Column', 'Priority', 'Assignee'];
  const rows = tasks.map((task) =>
    h('tr', { key: task.id }, [
      h('td', { class: 'card-id' }, task.id),
      h('td', { class: 'cell-title' }, task.title),
      h(
        'td',
        h(
          'span',
          { class: `col-pill col-${task.column}` },
          columns.find((column) => column.id === task.column)?.title,
        ),
      ),
      h(
        'td',
        h('span', { class: `badge badge-${task.priority}` }, [
          h('span', { class: 'badge-dot', 'aria-hidden': 'true' }),
          task.priority,
        ]),
      ),
      h('td', task.assignee || h('span', { class: 'muted' }, '—')),
    ]),
  );

  return h(
    'div',
    {
      class: 'modal-backdrop',
      onMousedown: (event: MouseEvent) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      },
    },
    h(
      'section',
      {
        class: 'modal list-modal',
        role: 'dialog',
        'aria-label': 'Task list',
        'aria-modal': 'true',
        onKeydown: (event: KeyboardEvent) => {
          if (event.key === 'Escape') {
            onClose();
          }
        },
      },
      [
        h('header', { class: 'modal-header' }, [
          h('h2', ['Tasks ', h('span', { class: 'list-count' }, String(tasks.length))]),
          h(
            'button',
            {
              type: 'button',
              class: 'icon-btn',
              'aria-label': 'Close task list',
              onClick: onClose,
            },
            '×',
          ),
        ]),
        h(
          'div',
          { class: 'list-body' },
          h('table', { class: 'task-table' }, [
            h('thead', h('tr', headers.map((label) => h('th', label)))),
            h('tbody', rows),
          ]),
        ),
      ],
    ),
  );
}

function renderChatStage() {
  return h(
    'section',
    { class: 'chat-stage' },
    h('div', { class: 'demo-chat-shell' }, [
      h(
        'p',
        { class: 'demo-inspector-hint' },
        'Inspect Jev routing, model requests, history and responses below each reply. Enable backend diagnostics with SMARTFRONT_DEBUG=true.',
      ),
      h(SmartChatPanel, {
        title: 'Board assistant',
        theme: 'light',
        voice: true,
        showDebug: import.meta.env.DEV,
      }),
    ]),
  );
}

function renderEditor(
  editor: { task?: Task; column: Column } | null,
  error: string,
  handlers: { onSave: (value: TaskDraft) => void; onDelete: (id: string) => void; onClose: () => void },
) {
  if (!editor) {
    return null;
  }
  return h(TaskEditor, {
    key: editor.task?.id ?? 'new',
    task: editor.task,
    column: editor.column,
    error,
    ...handlers,
  });
}

function renderBoardMain(props: {
  tasks: Task[];
  search: string;
  priority: string;
  onSearch: (value: string) => void;
  onPriority: (value: string) => void;
  onEdit: (task: Task) => void;
  onCreate: (column: Column) => void;
  onMove: (payload: { id: string; column: Column }) => void;
  onReset: () => void;
}) {
  return h(BoardView, props);
}

export const App = defineComponent({
  setup() {
    const board = useBoard();
    const mode = ref<'board' | 'ai'>('board');
    const search = ref('');
    const priority = ref('');
    const editor = ref<{ task?: Task; column: Column } | null>(null);
    const list = ref<Task[] | null>(null);
    const error = ref('');

    useBoardIntegration({
      state: () => board.state,
      change: board.change,
      showBoard: (term) => {
        search.value = term;
        mode.value = 'board';
      },
      showList: (tasks) => {
        list.value = tasks;
      },
    });

    useSmartContext('app', () => ({
      today: new Date().toISOString().slice(0, 10),
      screen: mode.value,
    }));

    const openEditor = (task?: Task, column: Column = 'todo') => {
      error.value = '';
      editor.value = { task, column };
    };

    const saveTask = (value: TaskDraft) => {
      try {
        board.change((state) => putTask(state, value, editor.value?.task?.id));
        editor.value = null;
      } catch (cause) {
        error.value = cause instanceof Error ? cause.message : String(cause);
      }
    };

    const removeTask = (id: string) => {
      if (!window.confirm(`Permanently delete ${id}?`)) {
        return;
      }
      board.change((state) => ({
        ...state,
        tasks: state.tasks.filter((task) => task.id !== id),
      }));
      editor.value = null;
    };

    const mainContent = () =>
      mode.value === 'board'
        ? renderBoardMain({
            tasks: board.tasks,
            search: search.value,
            priority: priority.value,
            onSearch: (value) => (search.value = value),
            onPriority: (value) => (priority.value = value),
            onEdit: (task) => openEditor(task),
            onCreate: (column) => openEditor(undefined, column),
            onMove: ({ id, column }) => board.change((state) => moveTask(state, id, column)),
            onReset: () => window.confirm('Reset this demo board?') && board.change(seedBoard),
          })
        : renderChatStage();

    return () =>
      h('div', { class: 'app' }, [
        renderHeader(mode.value, (next) => (mode.value = next)),
        h('main', { class: 'main' }, mainContent()),
        renderEditor(editor.value, error.value, {
          onSave: saveTask,
          onDelete: removeTask,
          onClose: () => (editor.value = null),
        }),
        renderTaskList(list.value, () => (list.value = null)),
      ]);
  },
});

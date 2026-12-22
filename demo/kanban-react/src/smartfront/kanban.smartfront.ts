import { defineSmartModule, freeText } from '@smartfront/core';
import { isOverdue, queryTasks, type TaskQuery } from '../board/query';
import { board, COLUMNS, type ColumnId } from '../board/store';

const COLUMN_TITLE = Object.fromEntries(COLUMNS.map((c) => [c.id, c.title])) as Record<
  ColumnId,
  string
>;

function formatTaskLabel(taskId: string): string {
  try {
    const task = board.find(taskId);
    return `${task.id} "${task.title}"`;
  } catch {
    return taskId;
  }
}

function describeQuery(query: TaskQuery): string {
  const parts = [
    query.text && `containing "${query.text}"`,
    query.column && `in ${COLUMN_TITLE[query.column]}`,
    query.priority && `${query.priority} priority`,
    query.assignee && `assigned to "${query.assignee}"`,
    query.tag && `tagged "${query.tag}"`,
    query.overdue !== undefined && (query.overdue ? 'overdue' : 'not overdue'),
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'all tasks';
}

export default defineSmartModule({
  name: 'kanban',
  actions: {
    findTasks: {
      description:
        'Find tasks by words in their title or description, or by person or tag, and get their ids. Use it whenever the user refers to a task by its name or content, then act on the returned ids.',
      params: {
        text: {
          type: 'free-text',
          description: "Words from the task's title or description, exactly as the user wrote them",
          required: false,
        },
        assignee: {
          type: 'free-text',
          description: "Person's name, as the user wrote it",
          required: false,
        },
        tag: {
          type: 'free-text',
          description: 'Tag, as the user wrote it',
          required: false,
        },
        column: {
          type: 'string',
          description: 'Only tasks in this column',
          required: false,
          enum: ['todo', 'doing', 'done'],
        },
        priority: {
          type: 'string',
          description: 'Only tasks with this priority',
          required: false,
          enum: ['low', 'medium', 'high'],
        },
      },
      groups: ['tasks'],
      examples: ['Move the milk task to done', 'Which tasks mention the login?'],
      execute: (query) => {
        const found = queryTasks(board.getState().tasks, query);
        // Only ids and fixed fields go back to the AI: never the matched text.
        return {
          count: found.length,
          tasks: found.slice(0, 20).map((task) => ({
            id: task.id,
            column: task.column,
            priority: task.priority,
            dueDate: task.dueDate,
            overdue: isOverdue(task),
          })),
        };
      },
      preview: (query) => {
        const found = queryTasks(board.getState().tasks, query);
        const head = found
          .slice(0, 5)
          .map((task) => `${task.id} "${task.title}"`)
          .join(', ');
        if (!found.length) {
          return `No tasks ${describeQuery(query)}`;
        }
        return `Found ${found.length} (${describeQuery(query)}): ${head}${found.length > 5 ? '…' : ''}`;
      },
    },

    createTask: {
      description: 'Create a new task on the board.',
      params: {
        title: {
          type: 'free-text',
          description: "Short title of the task, in the user's words",
          required: true,
        },
        description: {
          type: 'free-text',
          description: "Longer details, in the user's words",
          required: false,
          input: 'textarea',
        },
        column: {
          type: 'string',
          description: 'Column to put the task in',
          required: false,
          enum: ['todo', 'doing', 'done'],
          default: 'todo',
        },
        priority: {
          type: 'string',
          description: 'Task priority',
          required: false,
          enum: ['low', 'medium', 'high'],
          default: 'medium',
        },
        assignee: {
          type: 'free-text',
          description: 'Name of the person responsible',
          required: false,
        },
        dueDate: {
          type: 'string',
          description: 'Due date in YYYY-MM-DD format',
          required: false,
          input: 'date',
        },
        tags: {
          type: 'string[]',
          description: 'Labels such as "bug" or "design"',
          required: false,
        },
      },
      groups: ['tasks'],
      examples: [
        'Add a task to buy milk',
        'Create a high priority bug "Checkout crashes" for Bruno due Friday',
      ],
      execute: (args) => {
        board.addTask(args);
      },
      preview: (args) => `New task "${args.title}" in ${COLUMN_TITLE[args.column ?? 'todo']}`,
    },

    updateTask: {
      description: 'Change fields of an existing task. Pass only the fields that change.',
      params: {
        taskId: {
          type: 'string',
          description: 'Task id, e.g. "T-3"',
          required: true,
          source: 'board.tasks.id',
        },
        title: {
          type: 'free-text',
          description: "New title, in the user's words",
          required: false,
        },
        description: {
          type: 'free-text',
          description: "New description, in the user's words",
          required: false,
          input: 'textarea',
        },
        priority: {
          type: 'string',
          description: 'New priority',
          required: false,
          enum: ['low', 'medium', 'high'],
        },
        assignee: {
          type: 'free-text',
          description: 'New assignee name',
          required: false,
        },
        dueDate: {
          type: 'string',
          description: 'New due date in YYYY-MM-DD format',
          required: false,
          input: 'date',
        },
        tags: {
          type: 'string[]',
          description: 'Full new list of tags (replaces existing)',
          required: false,
        },
      },
      groups: ['tasks'],
      examples: ['Make T-2 high priority', 'Assign T-1 to Carla'],
      execute: ({ taskId, ...patch }) => {
        board.updateTask(taskId, patch);
      },
      preview: ({ taskId, ...patch }) => {
        const changes = Object.entries(patch)
          .map(([key, value]) => `${key} → ${Array.isArray(value) ? value.join(', ') : value}`)
          .join(', ');
        return `Update ${formatTaskLabel(taskId)}: ${changes}`;
      },
    },

    moveTask: {
      description: 'Move a task to another column (change its status).',
      params: {
        taskId: {
          type: 'string',
          description: 'Task id, e.g. "T-3"',
          required: true,
          source: 'board.tasks.id',
        },
        column: {
          type: 'string',
          description: 'Destination column',
          required: true,
          enum: ['todo', 'doing', 'done'],
        },
      },
      groups: ['tasks'],
      examples: ['Move T-4 to done', 'Start working on T-3'],
      execute: ({ taskId, column }) => {
        board.moveTask(taskId, column);
      },
      preview: ({ taskId, column }) => `Move ${formatTaskLabel(taskId)} → ${COLUMN_TITLE[column]}`,
    },

    deleteTask: {
      description: 'Permanently delete a task.',
      params: {
        taskId: {
          type: 'string',
          description: 'Task id, e.g. "T-3"',
          required: true,
          source: 'board.tasks.id',
        },
      },
      groups: ['tasks'],
      examples: ['Delete T-5'],
      danger: { word: 'delete', wait: 5 },
      execute: ({ taskId }) => {
        board.deleteTask(taskId);
      },
      preview: ({ taskId }) => {
        try {
          const task = board.find(taskId);
          const assignee = task.assignee ? `, ${task.assignee}` : '';
          return `Permanently delete ${task.id} "${task.title}" (${COLUMN_TITLE[task.column]}, ${task.priority} priority${assignee}).`;
        } catch {
          return `Delete ${taskId} (not found)`;
        }
      },
    },

    clearColumn: {
      description: 'Delete every task in a column, e.g. to archive finished work.',
      params: {
        column: {
          type: 'string',
          description: 'Column to empty',
          required: true,
          enum: ['todo', 'doing', 'done'],
        },
      },
      groups: ['tasks'],
      examples: ['Clear all done tasks'],
      danger: { word: 'delete', wait: 5 },
      execute: ({ column }) => {
        board.clearColumn(column);
      },
      preview: ({ column }) => {
        const doomed = board.getState().tasks.filter((task) => task.column === column);
        if (!doomed.length) {
          return `"${COLUMN_TITLE[column]}" is already empty.`;
        }
        const lines = doomed.map((task) => `• ${task.id} "${task.title}"`);
        return [
          `Permanently delete all ${doomed.length} task(s) in "${COLUMN_TITLE[column]}":`,
          ...lines,
        ].join('\n');
      },
    },
  },

  contexts: {
    board: {
      groups: ['tasks'],
      get: () => ({
        columns: COLUMNS,
        tasks: board.getState().tasks.map((task) => ({
          id: task.id,
          column: task.column,
          priority: task.priority,
          ...(task.dueDate && { dueDate: task.dueDate }),
          ...(isOverdue(task) && { overdue: true }),
          // Free text: hidden from the AI in strict mode.
          title: freeText(task.title),
          ...(task.description && { description: freeText(task.description) }),
          ...(task.assignee && { assignee: freeText(task.assignee) }),
          ...(task.tags.length && { tags: freeText(task.tags) }),
        })),
      }),
    },
  },
});

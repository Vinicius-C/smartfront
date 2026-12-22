import { defineSmartModule, freeText } from '@smartfront/core';
import {
  columns,
  draft,
  findTask,
  moveTask,
  putTask,
  visibleTasks,
  type BoardPort,
} from '../board';

/** Reuses the application's existing state port; each app/component supplies its own instance. */
export function createBoardModule(board: BoardPort) {
  return defineSmartModule({
    name: 'kanban',
    actions: {
      moveTask: {
        description: 'Move a task to another column',
        groups: ['tasks'],
        params: {
          taskId: { source: 'board.tasks.id' },
          column: { enum: ['todo', 'doing', 'done'] },
        },
        examples: ['Move T-4 to done'],
        preview: ({ taskId, column }) =>
          `Move ${taskId} "${findTask(board.state(), taskId).title}" to ${column}`,
        execute: ({ taskId, column }) => board.change((state) => moveTask(state, taskId, column)),
      },

      createTask: {
        description: 'Create a task',
        groups: ['tasks'],
        params: {
          title: { type: 'free-text' },
          description: { type: 'free-text', required: false, input: 'textarea' },
          column: { enum: ['todo', 'doing', 'done'], required: false },
          priority: { enum: ['low', 'medium', 'high'], required: false },
          assignee: { type: 'free-text', required: false },
          dueDate: { type: 'string', required: false, input: 'date' },
        },
        examples: ['Add a task to buy milk'],
        preview: ({ title }) => `Create "${title}"`,
        execute: ({ title, description, column, priority, assignee, dueDate }) =>
          board.change((state) =>
            putTask(state, {
              ...draft(),
              title,
              description: description ?? '',
              column: column ?? 'todo',
              priority: priority ?? 'medium',
              assignee: assignee ?? '',
              dueDate: dueDate ?? '',
            }),
          ),
      },

      deleteTask: {
        description: 'Permanently delete a task',
        groups: ['tasks'],
        params: {
          taskId: { source: 'board.tasks.id' },
        },
        danger: { word: 'delete', wait: 5 },
        examples: ['Delete T-5'],
        preview: ({ taskId }) =>
          `Permanently delete ${taskId} "${findTask(board.state(), taskId).title}"`,
        execute: ({ taskId }) =>
          board.change((state) => {
            findTask(state, taskId);
            return {
              ...state,
              tasks: state.tasks.filter((task) => task.id !== taskId),
            };
          }),
      },

      findTasks: {
        description:
          'Find tasks by their text, person or tag and return only IDs and fixed fields. Search before acting on hidden titles.',
        groups: ['tasks'],
        params: {
          text: { type: 'free-text' },
        },
        examples: ['Find tasks about login'],
        preview: ({ text }) => `Find tasks containing "${text}"`,
        execute: ({ text }) => ({
          tasks: visibleTasks(board.state().tasks, text).map(({ id, column, priority }) => ({
            id,
            column,
            priority,
          })),
        }),
      },

      listTasks: {
        description: 'Show a list of tasks for the user to read, optionally filtered by text',
        groups: ['tasks'],
        params: {
          text: { type: 'free-text', required: false },
        },
        examples: ['List all tasks'],
        execute: ({ text }) => {
          board.showList(visibleTasks(board.state().tasks, text ?? ''));
        },
      },

      showBoard: {
        description: 'Open the visual Kanban board, optionally filtered by text',
        params: {
          search: { type: 'free-text', required: false },
        },
        examples: ['Open the board'],
        execute: ({ search }) => board.showBoard(search ?? ''),
      },
    },

    contexts: {
      board: {
        groups: ['tasks'],
        get: () => ({
          columns,
          tasks: board.state().tasks.map((task) => ({
            ...task,
            title: freeText(task.title),
            description: freeText(task.description),
            assignee: freeText(task.assignee),
            tags: freeText(task.tags),
          })),
        }),
      },
    },
  });
}

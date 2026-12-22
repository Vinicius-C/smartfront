import { useSmartOperation } from '@smartfront/react';
import type { TaskQuery } from '../board/query';

interface ViewIntegrationHandlers {
  showBoard: (term?: string) => void;
  showList: (query: TaskQuery) => void;
}

/** View callbacks belong to App's instance; this explicit bridge retains their lifecycle. */
export function useViewIntegration({ showBoard, showList }: ViewIntegrationHandlers) {
  useSmartOperation('showBoard', ({ search }) => showBoard(search), {
    description: 'Open the visual Kanban board, optionally filtered.',
    params: {
      search: { type: 'free-text', required: false },
    },
    examples: ['Open the board'],
  });

  useSmartOperation('listTasks', (query) => showList(query), {
    description: 'Show a list of tasks in a popup, with optional filters and sorting.',
    groups: ['tasks'],
    params: {
      text: { type: 'free-text', required: false },
      column: { enum: ['todo', 'doing', 'done'], required: false },
      priority: { enum: ['low', 'medium', 'high'], required: false },
      assignee: { type: 'free-text', required: false },
      tag: { type: 'free-text', required: false },
      overdue: { type: 'boolean', required: false },
      sortBy: {
        enum: ['column', 'dueDate', 'priority', 'title'],
        required: false,
        default: 'column',
      },
    },
    examples: ['List all tasks', 'Show tasks that contain "milk"'],
    preview: () => 'Show the selected tasks in a popup',
  });
}

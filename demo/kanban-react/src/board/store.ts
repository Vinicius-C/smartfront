import { useSyncExternalStore } from 'react';

export type ColumnId = 'todo' | 'doing' | 'done';
export type Priority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description: string;
  column: ColumnId;
  priority: Priority;
  assignee?: string;
  /** YYYY-MM-DD */
  dueDate?: string;
  tags: string[];
  createdAt: number;
}

export type TaskInput = Partial<Omit<Task, 'id' | 'createdAt'>> & { title: string };
export type TaskPatch = Partial<Omit<Task, 'id' | 'createdAt' | 'column'>>;

export const COLUMNS: { id: ColumnId; title: string }[] = [
  { id: 'todo', title: 'To do' },
  { id: 'doing', title: 'In progress' },
  { id: 'done', title: 'Done' },
];

interface BoardState {
  tasks: Task[];
  nextId: number;
}

const STORAGE_KEY = 'smartfront-kanban-v1';
const DAY_MS = 86_400_000;

function seed(): BoardState {
  const day = (offset: number) => new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
  const createdAt = Date.now();

  return {
    nextId: 6,
    tasks: [
      {
        id: 'T-1',
        title: 'Design landing page',
        description: 'Hero, pricing and FAQ sections.',
        column: 'doing',
        priority: 'high',
        assignee: 'Ana',
        dueDate: day(2),
        tags: ['design'],
        createdAt,
      },
      {
        id: 'T-2',
        title: 'Set up CI pipeline',
        description: 'Run lint and tests on every PR.',
        column: 'todo',
        priority: 'medium',
        assignee: 'Bruno',
        tags: ['devops'],
        createdAt,
      },
      {
        id: 'T-3',
        title: 'Write onboarding emails',
        description: 'Welcome new customers.',
        column: 'todo',
        priority: 'low',
        dueDate: day(7),
        tags: ['marketing'],
        createdAt,
      },
      {
        id: 'T-4',
        title: 'Fix login redirect bug',
        description: 'Users land on 404 after OAuth login.',
        column: 'todo',
        priority: 'high',
        assignee: 'Carla',
        dueDate: day(-1),
        tags: ['bug'],
        createdAt,
      },
      {
        id: 'T-5',
        title: 'Kickoff meeting',
        description: 'Agree on milestones for the next release.',
        column: 'done',
        priority: 'medium',
        assignee: 'Ana',
        tags: [],
        createdAt,
      },
    ],
  };
}

function load(): BoardState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as BoardState;
    }
  } catch {
    // Persistence is optional when localStorage is unavailable.
  }
  return seed();
}

let state: BoardState = load();
const listeners = new Set<() => void>();

function set(next: BoardState) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
  listeners.forEach((listener) => listener());
}

function findTask(id: string): Task {
  const normalized = id.trim().toUpperCase().replace(/^(\d+)$/, 'T-$1');
  const task = state.tasks.find((entry) => entry.id === normalized);
  if (!task) {
    throw new Error(`Task ${id} not found`);
  }
  return task;
}

/**
 * Synchronous store shared by the UI and AI operations.
 * Methods throw on bad input so the AI receives a readable error and can recover.
 */
export const board = {
  getState: () => state,

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  find: findTask,

  addTask(input: TaskInput): Task {
    const title = input.title.trim();
    if (!title) {
      throw new Error('A task needs a title');
    }

    const task: Task = {
      id: `T-${state.nextId}`,
      title,
      description: input.description?.trim() ?? '',
      column: input.column ?? 'todo',
      priority: input.priority ?? 'medium',
      assignee: input.assignee?.trim() || undefined,
      dueDate: input.dueDate || undefined,
      tags: input.tags ?? [],
      createdAt: Date.now(),
    };

    set({ tasks: [...state.tasks, task], nextId: state.nextId + 1 });
    return task;
  },

  updateTask(id: string, patch: TaskPatch): Task {
    const current = findTask(id);
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as TaskPatch;
    const updated = { ...current, ...clean };

    set({
      ...state,
      tasks: state.tasks.map((task) => (task.id === current.id ? updated : task)),
    });
    return updated;
  },

  /** Moves a task to a column, optionally before another task (for drag & drop). */
  moveTask(id: string, column: ColumnId, beforeId?: string) {
    const task = findTask(id);
    const rest = state.tasks.filter((entry) => entry.id !== task.id);
    const moved = { ...task, column };
    const index = beforeId ? rest.findIndex((entry) => entry.id === beforeId) : -1;

    if (index >= 0) {
      rest.splice(index, 0, moved);
    } else {
      rest.push(moved);
    }
    set({ ...state, tasks: rest });
  },

  deleteTask(id: string) {
    const task = findTask(id);
    set({ ...state, tasks: state.tasks.filter((entry) => entry.id !== task.id) });
  },

  clearColumn(column: ColumnId): number {
    const count = state.tasks.filter((task) => task.column === column).length;
    set({ ...state, tasks: state.tasks.filter((task) => task.column !== column) });
    return count;
  },

  reset() {
    set(seed());
  },
};

export function useBoard() {
  return useSyncExternalStore(board.subscribe, board.getState);
}

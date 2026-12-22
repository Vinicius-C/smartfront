import type { SmartClient } from '@smartfront/core';
import { createBoardModule } from './smartfront/kanban.smartfront';

export const columns = [
  { id: 'todo', title: 'To do' },
  { id: 'doing', title: 'In progress' },
  { id: 'done', title: 'Done' },
] as const;

export type Column = (typeof columns)[number]['id'];
export type Priority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description: string;
  column: Column;
  priority: Priority;
  assignee: string;
  dueDate: string;
  tags: string[];
}

export interface BoardState {
  tasks: Task[];
  nextId: number;
}

export interface TaskDraft {
  title: string;
  description: string;
  column: Column;
  priority: Priority;
  assignee: string;
  dueDate: string;
  tags: string;
}

export interface BoardPort {
  state: () => BoardState;
  change: (transform: (state: BoardState) => BoardState) => void;
  showBoard: (search: string) => void;
  showList: (tasks: Task[]) => void;
}

const DAY_MS = 86_400_000;

function isoDay(offset = 0): string {
  return new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
}

export function draft(task?: Task, column: Column = 'todo'): TaskDraft {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    column: task?.column ?? column,
    priority: task?.priority ?? 'medium',
    assignee: task?.assignee ?? '',
    dueDate: task?.dueDate ?? '',
    tags: task?.tags.join(', ') ?? '',
  };
}

export function seedBoard(): BoardState {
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
        dueDate: isoDay(2),
        tags: ['design'],
      },
      {
        id: 'T-2',
        title: 'Set up CI pipeline',
        description: 'Run lint and tests on every PR.',
        column: 'todo',
        priority: 'medium',
        assignee: 'Bruno',
        dueDate: '',
        tags: ['devops'],
      },
      {
        id: 'T-3',
        title: 'Write onboarding emails',
        description: 'Welcome new customers.',
        column: 'todo',
        priority: 'low',
        assignee: '',
        dueDate: isoDay(7),
        tags: ['marketing'],
      },
      {
        id: 'T-4',
        title: 'Fix login redirect bug',
        description: 'Users land on 404 after OAuth login.',
        column: 'todo',
        priority: 'high',
        assignee: 'Carla',
        dueDate: isoDay(-1),
        tags: ['bug'],
      },
      {
        id: 'T-5',
        title: 'Kickoff meeting',
        description: 'Agree on milestones for the next release.',
        column: 'done',
        priority: 'medium',
        assignee: 'Ana',
        dueDate: '',
        tags: [],
      },
    ],
  };
}

export function loadBoard(key: string): BoardState {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as BoardState | null;
    if (saved && Number.isInteger(saved.nextId) && Array.isArray(saved.tasks)) {
      return saved;
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
  return seedBoard();
}

export function saveBoard(key: string, state: BoardState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Persistence is optional.
  }
}

export function findTask(state: BoardState, id: string): Task {
  const task = state.tasks.find((entry) => entry.id === id);
  if (!task) {
    throw new Error(`Task ${id} not found`);
  }
  return task;
}

export function overdue(task: Task): boolean {
  return Boolean(task.dueDate) && task.column !== 'done' && task.dueDate < isoDay();
}

export function formatDueDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function avatarInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function avatarColor(name: string): string {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360;
  }
  return `hsl(${hash} 62% 46%)`;
}

export function visibleTasks(tasks: Task[], search: string, priority = ''): Task[] {
  const term = search.toLowerCase().trim();
  return tasks.filter((task) => {
    if (priority && task.priority !== priority) {
      return false;
    }
    const searchable = [task.id, task.title, task.description, task.assignee, ...task.tags]
      .join(' ')
      .toLowerCase();
    return searchable.includes(term);
  });
}

export function putTask(state: BoardState, input: TaskDraft, id?: string): BoardState {
  const title = input.title.trim();
  if (!title) {
    throw new Error('A task needs a title');
  }

  if (id) {
    findTask(state, id);
  }

  const tags = input.tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  const task: Task = {
    ...input,
    title,
    id: id ?? `T-${state.nextId}`,
    tags,
  };

  return {
    nextId: id ? state.nextId : state.nextId + 1,
    tasks: id
      ? state.tasks.map((entry) => (entry.id === id ? task : entry))
      : [...state.tasks, task],
  };
}

export function moveTask(state: BoardState, id: string, column: Column): BoardState {
  findTask(state, id);
  return {
    ...state,
    tasks: state.tasks.map((task) => (task.id === id ? { ...task, column } : task)),
  };
}

export function registerBoardAI(client: SmartClient, board: BoardPort): () => void {
  return client.registerModules([createBoardModule(board)]);
}

import { COLUMNS, type ColumnId, type Priority, type Task } from './store';

export type SortBy = 'column' | 'dueDate' | 'priority' | 'title';

export interface TaskQuery {
  /** Words that must appear in the title or description (matched here, never by the AI). */
  text?: string;
  column?: ColumnId;
  priority?: Priority;
  assignee?: string;
  tag?: string;
  overdue?: boolean;
  sortBy?: SortBy;
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const COLUMN_RANK = Object.fromEntries(COLUMNS.map((column, index) => [column.id, index])) as Record<
  ColumnId,
  number
>;

export const today = () => new Date().toISOString().slice(0, 10);

export function isOverdue(task: Task): boolean {
  return Boolean(task.dueDate) && task.column !== 'done' && task.dueDate! < today();
}

/** Case- and accent-insensitive "contains". */
export function textMatches(haystack: string | undefined, needle: string | undefined): boolean {
  if (!needle) {
    return true;
  }
  if (!haystack) {
    return false;
  }
  const normalize = (value: string) =>
    value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return normalize(haystack).includes(normalize(needle.trim()));
}

function matchesQuery(task: Task, query: TaskQuery): boolean {
  if (query.text && !textMatches(`${task.title} ${task.description}`, query.text)) {
    return false;
  }
  if (query.column && task.column !== query.column) {
    return false;
  }
  if (query.priority && task.priority !== query.priority) {
    return false;
  }
  if (query.assignee && !textMatches(task.assignee, query.assignee)) {
    return false;
  }
  if (query.tag && !task.tags.some((tag) => textMatches(tag, query.tag))) {
    return false;
  }
  return query.overdue === undefined || isOverdue(task) === query.overdue;
}

function compareByDueDate(a: Task, b: Task): number {
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
}

const SORTERS: Record<SortBy, (a: Task, b: Task) => number> = {
  column: (a, b) =>
    COLUMN_RANK[a.column] - COLUMN_RANK[b.column] ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
  dueDate: (a, b) =>
    compareByDueDate(a, b) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
  priority: (a, b) =>
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || compareByDueDate(a, b),
  title: (a, b) => a.title.localeCompare(b.title),
};

export function queryTasks(tasks: Task[], query: TaskQuery): Task[] {
  return tasks.filter((task) => matchesQuery(task, query)).sort(SORTERS[query.sortBy ?? 'column']);
}

import { useEffect, useState } from 'react';
import { isOverdue, queryTasks, type SortBy, type TaskQuery } from '../board/query';
import { COLUMNS, useBoard, type Task } from '../board/store';
import { TaskModal } from './TaskModal';

interface TaskListModalProps {
  query: TaskQuery;
  onChange: (query: TaskQuery) => void;
  onClose: () => void;
}

const SORT_LABELS: Record<SortBy, string> = {
  column: 'Column',
  dueDate: 'Due date',
  priority: 'Priority',
  title: 'Title',
};

const COLUMN_TITLES = Object.fromEntries(COLUMNS.map((col) => [col.id, col.title]));

/** Read-only list of tasks matching a query; opened by the AI (`listTasks`) in either mode. */
export function TaskListModal({ query, onChange, onClose }: TaskListModalProps) {
  const { tasks } = useBoard();
  const [editing, setEditing] = useState<Task | null>(null);
  const results = queryTasks(tasks, query);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !editing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, editing]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal list-modal" role="dialog" aria-label="Task list">
        <header className="modal-header">
          <h2>
            Tasks <span className="list-count">{results.length}</span>
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <ListControls query={query} onChange={onChange} />

        <div className="list-body">
          {results.length === 0 ? (
            <p className="muted list-empty">No tasks match these filters.</p>
          ) : (
            <TaskTable tasks={results} onSelect={setEditing} />
          )}
        </div>
      </div>

      {editing && (
        <TaskModal task={editing} column={editing.column} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function TaskTable({ tasks, onSelect }: { tasks: Task[]; onSelect: (task: Task) => void }) {
  return (
    <table className="task-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Title</th>
          <th>Column</th>
          <th>Priority</th>
          <th>Assignee</th>
          <th>Due</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => (
          <tr
            key={task.id}
            onClick={() => onSelect(task)}
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelect(task)}
          >
            <td className="card-id">{task.id}</td>
            <td>
              <div className="cell-title">{task.title}</div>
              {task.tags.length > 0 && (
                <div className="tags">
                  {task.tags.map((tag) => (
                    <span key={tag} className="tag">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </td>
            <td>
              <span className={`col-pill col-${task.column}`}>{COLUMN_TITLES[task.column]}</span>
            </td>
            <td>
              <span className={`badge badge-${task.priority}`}>
                <span className="badge-dot" aria-hidden />
                {task.priority}
              </span>
            </td>
            <td>{task.assignee ?? <span className="muted">—</span>}</td>
            <td className={isOverdue(task) ? 'due overdue' : 'due'}>
              {task.dueDate ?? <span className="muted">—</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function activeFilters(query: TaskQuery): [keyof TaskQuery, string][] {
  const filters: [keyof TaskQuery, string][] = [];
  if (query.text) filters.push(['text', `"${query.text}"`]);
  if (query.column) filters.push(['column', COLUMN_TITLES[query.column]]);
  if (query.priority) filters.push(['priority', `${query.priority} priority`]);
  if (query.assignee) filters.push(['assignee', query.assignee]);
  if (query.tag) filters.push(['tag', `#${query.tag}`]);
  if (query.overdue !== undefined) {
    filters.push(['overdue', query.overdue ? 'Overdue' : 'Not overdue']);
  }
  return filters;
}

function ListControls({ query, onChange }: Pick<TaskListModalProps, 'query' | 'onChange'>) {
  const filters = activeFilters(query);

  const removeFilter = (key: keyof TaskQuery) => {
    const next = { ...query };
    delete next[key];
    onChange(next);
  };

  return (
    <div className="list-controls">
      <div className="filter-chips">
        {filters.length === 0 && <span className="muted">All tasks</span>}
        {filters.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="filter-chip"
            onClick={() => removeFilter(key)}
            title="Remove filter"
          >
            {label} <span aria-hidden>×</span>
          </button>
        ))}
      </div>
      <label className="sort">
        Sort
        <select
          value={query.sortBy ?? 'column'}
          onChange={(e) => onChange({ ...query, sortBy: e.target.value as SortBy })}
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

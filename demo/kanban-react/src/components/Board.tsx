import { useState } from 'react';
import { isOverdue } from '../board/query';
import { board, COLUMNS, useBoard, type ColumnId, type Priority, type Task } from '../board/store';
import { TaskCard } from './TaskCard';
import { TaskModal } from './TaskModal';

interface BoardProps {
  search: string;
  onSearchChange: (value: string) => void;
}

type EditingState = { task?: Task; column: ColumnId } | null;

function matchesFilter(task: Task, term: string, priority: Priority | ''): boolean {
  if (priority && task.priority !== priority) {
    return false;
  }
  if (!term) {
    return true;
  }
  const haystack = [task.id, task.title, task.description, task.assignee ?? '', ...task.tags];
  return haystack.some((field) => field.toLowerCase().includes(term));
}

export function Board({ search, onSearchChange }: BoardProps) {
  const { tasks } = useBoard();
  const [priority, setPriority] = useState<Priority | ''>('');
  const [editing, setEditing] = useState<EditingState>(null);
  const [dragOver, setDragOver] = useState<ColumnId | null>(null);

  const term = search.trim().toLowerCase();
  const visible = tasks.filter((task) => matchesFilter(task, term, priority));

  const handleDrop = (event: React.DragEvent, column: ColumnId, beforeId?: string) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(null);
    const id = event.dataTransfer.getData('text/plain');
    if (id && id !== beforeId) {
      board.moveTask(id, column, beforeId);
    }
  };

  return (
    <div className="board-page">
      <BoardHeading tasks={tasks} />

      <div className="toolbar">
        <TaskSearch search={search} onSearchChange={onSearchChange} />
        <select
          aria-label="Filter priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as Priority | '')}
        >
          <option value="">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>
        <div className="toolbar-spacer" />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => confirm('Reset the board to the demo data?') && board.reset()}
        >
          Reset demo
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing({ column: 'todo' })}
        >
          + New task
        </button>
      </div>

      <div className="columns">
        {COLUMNS.map((col) => (
          <BoardColumn
            key={col.id}
            id={col.id}
            title={col.title}
            items={visible.filter((task) => task.column === col.id)}
            filtered={Boolean(term || priority)}
            isDragOver={dragOver === col.id}
            onDragOver={() => setDragOver(col.id)}
            onDragLeave={() => setDragOver(null)}
            onDrop={handleDrop}
            onEdit={(task) => setEditing({ task, column: task.column })}
          />
        ))}
      </div>

      {editing && (
        <TaskModal task={editing.task} column={editing.column} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function BoardHeading({ tasks }: { tasks: Task[] }) {
  const overdueCount = tasks.filter(isOverdue).length;
  const doneCount = tasks.filter((task) => task.column === 'done').length;

  return (
    <div className="board-heading">
      <div>
        <h1>Project board</h1>
        <p>Drag cards across columns or switch to AI mode to update the board by chat.</p>
      </div>
      <div className="board-stats">
        <span className="stat-pill">{tasks.length} tasks</span>
        <span className="stat-pill stat-pill-done">{doneCount} done</span>
        {overdueCount > 0 && (
          <span className="stat-pill stat-pill-alert">{overdueCount} overdue</span>
        )}
      </div>
    </div>
  );
}

interface BoardColumnProps {
  id: ColumnId;
  title: string;
  items: Task[];
  filtered: boolean;
  isDragOver: boolean;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: (event: React.DragEvent, column: ColumnId, beforeId?: string) => void;
  onEdit: (task: Task) => void;
}

function BoardColumn({
  id,
  title,
  items,
  filtered,
  isDragOver,
  onDragOver,
  onDragLeave,
  onDrop,
  onEdit,
}: BoardColumnProps) {
  return (
    <section
      className={`column column-${id}${isDragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          onDragLeave();
        }
      }}
      onDrop={(e) => onDrop(e, id)}
    >
      <header className="column-header">
        <span className="column-dot" />
        <h2>{title}</h2>
        <span className="count">{items.length}</span>
      </header>
      <div className="cards">
        {items.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            onOpen={() => onEdit(task)}
            onDropBefore={(e) => onDrop(e, id, task.id)}
          />
        ))}
        {!items.length && (
          <div className="empty-column">{filtered ? 'No matching tasks' : 'Drop tasks here'}</div>
        )}
      </div>
      <QuickAdd column={id} />
    </section>
  );
}

function TaskSearch({ search, onSearchChange }: BoardProps) {
  return (
    <div className="search">
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search tasks, people, tags…"
        aria-label="Search tasks"
      />
      {search && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => onSearchChange('')}
          aria-label="Clear search"
        >
          ×
        </button>
      )}
    </div>
  );
}

function QuickAdd({ column }: { column: ColumnId }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  if (!open) {
    return (
      <button type="button" className="quick-add-btn" onClick={() => setOpen(true)}>
        + Add task
      </button>
    );
  }

  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) {
          board.addTask({ title, column });
        }
        setTitle('');
      }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        onBlur={() => !title && setOpen(false)}
        placeholder="Task title, then Enter"
      />
    </form>
  );
}

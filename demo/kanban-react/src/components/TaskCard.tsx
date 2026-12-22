import { isOverdue } from '../board/query';
import type { Task } from '../board/store';

interface TaskCardProps {
  task: Task;
  onOpen: () => void;
  onDropBefore: (event: React.DragEvent) => void;
}

export function TaskCard({ task, onOpen, onDropBefore }: TaskCardProps) {
  const overdue = isOverdue(task);

  return (
    <article
      className={`card priority-${task.priority}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDropBefore}
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <div className="card-top">
        <span className="card-id">{task.id}</span>
        <span className={`badge badge-${task.priority}`}>
          <span className="badge-dot" aria-hidden />
          {task.priority}
        </span>
      </div>

      <h3 className="card-title">{task.title}</h3>
      {task.description && <p className="card-desc">{task.description}</p>}

      {task.tags.length > 0 && (
        <div className="tags">
          {task.tags.map((tag) => (
            <span key={tag} className="tag">
              #{tag}
            </span>
          ))}
        </div>
      )}

      {(task.assignee || task.dueDate) && (
        <div className="card-footer">
          {task.dueDate ? (
            <span className={`due${overdue ? ' overdue' : ''}`}>
              <CalendarIcon />
              {overdue ? 'Overdue · ' : ''}
              {formatDate(task.dueDate)}
            </span>
          ) : (
            <span />
          )}
          {task.assignee && (
            <span
              className="avatar"
              title={task.assignee}
              style={{ background: colorFor(task.assignee) }}
            >
              {initials(task.assignee)}
            </span>
          )}
        </div>
      )}
    </article>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <rect x="2" y="3" width="12" height="11" rx="2" />
      <path d="M5 1.5v3M11 1.5v3M2 6.5h12" />
    </svg>
  );
}

function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function colorFor(name: string): string {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360;
  }
  return `hsl(${hash} 62% 46%)`;
}

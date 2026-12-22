import { useEffect, useState } from 'react';
import { board, COLUMNS, type ColumnId, type Priority, type Task } from '../board/store';

interface TaskModalProps {
  task?: Task;
  column: ColumnId;
  onClose: () => void;
}

interface TaskFormState {
  title: string;
  description: string;
  column: ColumnId;
  priority: Priority;
  assignee: string;
  dueDate: string;
  tags: string;
}

function initialFields(column: ColumnId, task?: Task): TaskFormState {
  const {
    title = '',
    description = '',
    column: selectedColumn = column,
    priority = 'medium',
    assignee = '',
    dueDate = '',
    tags = [],
  }: Partial<Task> = task ?? {};

  return {
    title,
    description,
    column: selectedColumn,
    priority,
    assignee,
    dueDate,
    tags: tags.join(', '),
  };
}

function useTaskEditor({ task, column, onClose }: TaskModalProps) {
  const [form, setForm] = useState<TaskFormState>(() => initialFields(column, task));

  const setField = <K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      return;
    }

    const payload = {
      title,
      description: form.description,
      priority: form.priority,
      assignee: form.assignee.trim() || undefined,
      dueDate: form.dueDate || undefined,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    };

    if (task) {
      board.updateTask(task.id, {
        ...payload,
        assignee: payload.assignee ?? '',
        dueDate: payload.dueDate ?? '',
      });
      if (form.column !== task.column) {
        board.moveTask(task.id, form.column);
      }
    } else {
      board.addTask({ ...payload, column: form.column });
    }
    onClose();
  };

  return { form, setField, handleSubmit };
}

export function TaskModal(props: TaskModalProps) {
  const { task, onClose } = props;
  const { form, setField, handleSubmit } = useTaskEditor(props);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form className="modal" onSubmit={handleSubmit}>
        <header className="modal-header">
          <h2>{task ? `Edit ${task.id}` : 'New task'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <TaskFormFields form={form} setField={setField} />

        <footer className="modal-footer">
          {task && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                board.deleteTask(task.id);
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <div className="toolbar-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {task ? 'Save changes' : 'Create task'}
          </button>
        </footer>
      </form>
    </div>
  );
}

interface TaskFormFieldsProps {
  form: TaskFormState;
  setField: <K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) => void;
}

function TaskFormFields({ form, setField }: TaskFormFieldsProps) {
  return (
    <div className="modal-fields">
      <label>
        Title
        <input
          autoFocus
          required
          value={form.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="What needs to get done?"
        />
      </label>
      <label>
        Description
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Add helpful context or links…"
        />
      </label>
      <div className="grid-2">
        <label>
          Column
          <select
            value={form.column}
            onChange={(e) => setField('column', e.target.value as ColumnId)}
          >
            {COLUMNS.map((col) => (
              <option key={col.id} value={col.id}>
                {col.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select
            value={form.priority}
            onChange={(e) => setField('priority', e.target.value as Priority)}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <label>
          Assignee
          <input
            value={form.assignee}
            onChange={(e) => setField('assignee', e.target.value)}
            placeholder="Name"
          />
        </label>
        <label>
          Due date
          <input
            type="date"
            value={form.dueDate}
            onChange={(e) => setField('dueDate', e.target.value)}
          />
        </label>
      </div>
      <label>
        Tags
        <input
          value={form.tags}
          onChange={(e) => setField('tags', e.target.value)}
          placeholder="bug, design, frontend"
        />
      </label>
    </div>
  );
}

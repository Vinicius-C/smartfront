import {
  Component,
  EventEmitter,
  Input,
  Output,
  signal,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import { columns, draft, type Column, type Task, type TaskDraft } from '../../demo-shared/board';

@Component({
  selector: 'demo-task-editor',
  standalone: true,
  template: `
    <div class="modal-backdrop" (mousedown)="backdrop($event)">
      <form
        class="modal demo-modal-body"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="task ? 'Edit task' : 'New task'"
        (submit)="submit($event)"
        (keydown.escape)="close.emit()"
      >
        <header class="modal-header">
          <h2>{{ task ? 'Edit ' + task.id : 'New task' }}</h2>
          <button
            type="button"
            class="icon-btn"
            aria-label="Close task editor"
            (click)="close.emit()"
          >
            ×
          </button>
        </header>

        <div class="modal-fields">
          <label>
            Title
            <input
              required
              [value]="form().title"
              placeholder="What needs to get done?"
              (input)="set('title', $event)"
            />
          </label>
          <label>
            Description
            <textarea
              rows="3"
              [value]="form().description"
              placeholder="Add helpful context or links…"
              (input)="set('description', $event)"
            ></textarea>
          </label>
          <div class="grid-2">
            <label>
              Column
              <select [value]="form().column" (change)="set('column', $event)">
                @for (choice of columns; track choice.id) {
                  <option [value]="choice.id" [selected]="choice.id === form().column">
                    {{ choice.title }}
                  </option>
                }
              </select>
            </label>
            <label>
              Priority
              <select [value]="form().priority" (change)="set('priority', $event)">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <div class="grid-2">
            <label>
              Assignee
              <input
                [value]="form().assignee"
                placeholder="Name"
                (input)="set('assignee', $event)"
              />
            </label>
            <label>
              Due date
              <input type="date" [value]="form().dueDate" (input)="set('dueDate', $event)" />
            </label>
          </div>
          <label>
            Tags (comma separated)
            <input
              [value]="form().tags"
              placeholder="bug, design, frontend"
              (input)="set('tags', $event)"
            />
          </label>
          @if (error) {
            <p class="demo-error" role="alert">{{ error }}</p>
          }
        </div>

        <footer class="modal-footer">
          @if (task) {
            <button type="button" class="btn btn-danger" (click)="remove.emit(task.id)">
              Delete
            </button>
          }
          <div class="toolbar-spacer"></div>
          <button type="button" class="btn btn-ghost" (click)="close.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save task</button>
        </footer>
      </form>
    </div>
  `,
})
export class TaskEditor implements OnChanges {
  @Input() task: Task | null = null;
  @Input() column: Column = 'todo';
  @Input() error = '';

  @Output() save = new EventEmitter<TaskDraft>();
  @Output() close = new EventEmitter<void>();
  @Output() remove = new EventEmitter<string>();

  readonly columns = columns;
  readonly form = signal<TaskDraft>(draft());

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['task'] || changes['column']) {
      this.form.set(draft(this.task ?? undefined, this.column));
    }
  }

  set(name: keyof TaskDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((current) => ({ ...current, [name]: value }));
  }

  submit(event: Event): void {
    event.preventDefault();
    this.save.emit(this.form());
  }

  backdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close.emit();
    }
  }
}

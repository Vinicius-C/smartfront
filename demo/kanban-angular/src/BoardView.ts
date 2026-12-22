import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  avatarColor,
  avatarInitials,
  columns,
  formatDueDate,
  overdue,
  visibleTasks,
  type Column,
  type Task,
} from '../../demo-shared/board';

@Component({
  selector: 'demo-board',
  standalone: true,
  template: `
    <section class="board-page">
      <div class="board-heading">
        <div>
          <h1>Project board</h1>
          <p>Keep the team moving. Ask the assistant to do the same work.</p>
        </div>
        <div class="board-stats">
          <span class="stat-pill">{{ tasks.length }} tasks</span>
          <span class="stat-pill stat-pill-done">{{ doneCount() }} done</span>
          @if (overdueCount() > 0) {
            <span class="stat-pill stat-pill-alert">{{ overdueCount() }} overdue</span>
          }
        </div>
      </div>

      <div class="toolbar">
        <label class="search">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            aria-label="Search tasks"
            placeholder="Search tasks, people or tags…"
            [value]="search"
            (input)="searchChange.emit(value($event))"
          />
          @if (search) {
            <button
              type="button"
              class="icon-btn"
              aria-label="Clear search"
              (click)="searchChange.emit('')"
            >
              ×
            </button>
          }
        </label>

        <select
          aria-label="Filter priority"
          [value]="priority"
          (change)="priorityChange.emit(value($event))"
        >
          <option value="">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>

        <span class="toolbar-spacer"></span>

        <button type="button" class="btn btn-ghost" (click)="reset.emit()">Reset demo</button>
        <button type="button" class="btn btn-primary" (click)="create.emit('todo')">
          + New task
        </button>
      </div>

      <div class="columns">
        @for (column of columns; track column.id) {
          <section
            [class]="'column column-' + column.id + (dragOver === column.id ? ' drag-over' : '')"
            (dragover)="onDragOver($event, column.id)"
            (dragleave)="onDragLeave($event)"
            (drop)="drop($event, column.id)"
          >
            <header class="column-header">
              <span class="column-dot"></span>
              <h2>{{ column.title }}</h2>
              <span class="count">{{ inColumn(column.id).length }}</span>
            </header>

            <div class="cards">
              @for (task of inColumn(column.id); track task.id) {
                <article
                  [class]="'card priority-' + task.priority"
                  draggable="true"
                  tabindex="0"
                  (dragstart)="drag($event, task.id)"
                  (keydown.enter)="keyboardEdit($event, task)"
                >
                  <div class="card-top">
                    <span class="card-id">{{ task.id }}</span>
                    <span [class]="'badge badge-' + task.priority">
                      <span class="badge-dot" aria-hidden="true"></span>
                      {{ task.priority }}
                    </span>
                  </div>

                  <h3 class="card-title">{{ task.title }}</h3>
                  @if (task.description) {
                    <p class="card-desc">{{ task.description }}</p>
                  }

                  @if (task.tags.length > 0) {
                    <div class="tags">
                      @for (tag of task.tags; track tag) {
                        <span class="tag">#{{ tag }}</span>
                      }
                    </div>
                  }

                  @if (task.dueDate || task.assignee) {
                    <div class="card-footer">
                      @if (task.dueDate) {
                        <span class="due" [class.overdue]="overdue(task)">
                          <svg
                            viewBox="0 0 16 16"
                            width="12"
                            height="12"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                            aria-hidden="true"
                          >
                            <rect x="2" y="3" width="12" height="11" rx="2" />
                            <path d="M5 1.5v3M11 1.5v3M2 6.5h12" />
                          </svg>
                          {{ dueLabel(task) }}
                        </span>
                      } @else {
                        <span></span>
                      }
                      @if (task.assignee) {
                        <span
                          class="avatar"
                          [style.background]="avatarColor(task.assignee)"
                          [title]="task.assignee"
                        >
                          {{ avatarInitials(task.assignee) }}
                        </span>
                      }
                    </div>
                  }

                  <div class="demo-card-actions">
                    <select
                      [attr.aria-label]="'Move ' + task.id"
                      [value]="task.column"
                      (change)="selectColumn($event, task.id)"
                    >
                      @for (choice of columns; track choice.id) {
                        <option [value]="choice.id" [selected]="choice.id === task.column">
                          {{ choice.title }}
                        </option>
                      }
                    </select>
                    <button
                      type="button"
                      [attr.aria-label]="'Edit ' + task.id"
                      (click)="edit.emit(task)"
                    >
                      Edit
                    </button>
                  </div>
                </article>
              } @empty {
                <p class="empty-column">No tasks here</p>
              }
            </div>

            <button type="button" class="quick-add-btn" (click)="create.emit(column.id)">
              + Add task
            </button>
          </section>
        }
      </div>
    </section>
  `,
})
export class BoardView {
  @Input({ required: true }) tasks: Task[] = [];
  @Input() search = '';
  @Input() priority = '';

  @Output() searchChange = new EventEmitter<string>();
  @Output() priorityChange = new EventEmitter<string>();
  @Output() edit = new EventEmitter<Task>();
  @Output() create = new EventEmitter<Column>();
  @Output() move = new EventEmitter<{ id: string; column: Column }>();
  @Output() reset = new EventEmitter<void>();

  readonly columns = columns;
  readonly overdue = overdue;
  readonly avatarColor = avatarColor;
  readonly avatarInitials = avatarInitials;
  dragOver: Column | null = null;

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  doneCount(): number {
    return this.tasks.filter((task) => task.column === 'done').length;
  }

  overdueCount(): number {
    return this.tasks.filter(overdue).length;
  }

  inColumn(column: Column): Task[] {
    return visibleTasks(this.tasks, this.search, this.priority).filter(
      (task) => task.column === column,
    );
  }

  dueLabel(task: Task): string {
    return `${overdue(task) ? 'Overdue · ' : ''}${formatDueDate(task.dueDate)}`;
  }

  selectColumn(event: Event, id: string): void {
    const column = this.value(event);
    if (columns.some((entry) => entry.id === column)) {
      this.move.emit({ id, column: column as Column });
    }
  }

  drag(event: DragEvent, id: string): void {
    event.dataTransfer?.setData('text/plain', id);
  }

  onDragOver(event: DragEvent, column: Column): void {
    event.preventDefault();
    this.dragOver = column;
  }

  onDragLeave(event: DragEvent): void {
    const target = event.currentTarget as HTMLElement | null;
    if (target && !target.contains(event.relatedTarget as Node | null)) {
      this.dragOver = null;
    }
  }

  drop(event: DragEvent, column: Column): void {
    event.preventDefault();
    this.dragOver = null;
    const id = event.dataTransfer?.getData('text/plain');
    if (id && this.tasks.some((task) => task.id === id)) {
      this.move.emit({ id, column });
    }
  }

  keyboardEdit(event: Event, task: Task): void {
    if (event.target === event.currentTarget) {
      this.edit.emit(task);
    }
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { SmartChatPanel, SmartfrontService } from '@smartfront/angular';
import {
  columns,
  loadBoard,
  moveTask,
  putTask,
  saveBoard,
  seedBoard,
  type BoardState,
  type Column,
  type Task,
  type TaskDraft,
} from '../../demo-shared/board';
import { bindBoardIntegration } from './smartfront/integration';
import { BoardView } from './BoardView';
import { TaskEditor } from './TaskEditor';

const STORAGE_KEY = 'smartfront-kanban-angular-v2';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [SmartChatPanel, BoardView, TaskEditor],
  template: `
    <div class="app">
      <header class="header">
        <div class="brand">
          <span class="brand-logo" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="brand-name">Smartfront Kanban</span>
          <span class="framework-badge framework-angular">Angular Signals</span>
        </div>
        <div class="header-right">
          <nav class="mode-switch" aria-label="View mode">
            <button
              type="button"
              [class.active]="mode() === 'board'"
              [attr.aria-pressed]="mode() === 'board'"
              (click)="mode.set('board')"
            >
              Board
            </button>
            <button
              type="button"
              [class.active]="mode() === 'ai'"
              [attr.aria-pressed]="mode() === 'ai'"
              (click)="mode.set('ai')"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" />
              </svg>
              AI mode
            </button>
          </nav>
        </div>
      </header>

      <main class="main">
        @if (mode() === 'board') {
          <demo-board
            [tasks]="tasks()"
            [search]="search()"
            [priority]="priority()"
            (searchChange)="search.set($event)"
            (priorityChange)="priority.set($event)"
            (edit)="open($event)"
            (create)="open(null, $event)"
            (move)="move($event)"
            (reset)="reset()"
          />
        } @else {
          <section class="chat-stage">
            <div class="demo-chat-shell">
              <p class="demo-inspector-hint">
                Inspect Jev routing, model requests, history and responses below each reply.
                Enable backend diagnostics with SMARTFRONT_DEBUG=true.
              </p>
              <smart-chat-panel
                title="Board assistant"
                theme="light"
                [voice]="true"
                [showDebug]="showDebug"
              />
            </div>
          </section>
        }
      </main>

      @if (editor(); as edit) {
        <demo-task-editor
          [task]="edit.task"
          [column]="edit.column"
          [error]="error()"
          (save)="save($event)"
          (close)="editor.set(null)"
          (remove)="remove($event)"
        />
      }

      @if (list(); as entries) {
        <div class="modal-backdrop" (mousedown)="closeListBackdrop($event)">
          <section
            class="modal list-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Task list"
            (keydown.escape)="list.set(null)"
          >
            <header class="modal-header">
              <h2>Tasks <span class="list-count">{{ entries.length }}</span></h2>
              <button
                type="button"
                class="icon-btn"
                aria-label="Close task list"
                (click)="list.set(null)"
              >
                ×
              </button>
            </header>
            <div class="list-body">
              <table class="task-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Task</th>
                    <th>Column</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                  </tr>
                </thead>
                <tbody>
                  @for (task of entries; track task.id) {
                    <tr>
                      <td class="card-id">{{ task.id }}</td>
                      <td class="cell-title">{{ task.title }}</td>
                      <td>
                        <span [class]="'col-pill col-' + task.column">
                          {{ columnTitle(task.column) }}
                        </span>
                      </td>
                      <td>
                        <span [class]="'badge badge-' + task.priority">
                          <span class="badge-dot" aria-hidden="true"></span>
                          {{ task.priority }}
                        </span>
                      </td>
                      <td>
                        @if (task.assignee) {
                          {{ task.assignee }}
                        } @else {
                          <span class="muted">—</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class App {
  readonly board = signal<BoardState>(loadBoard(STORAGE_KEY));
  readonly tasks = computed(() => this.board().tasks);
  readonly mode = signal<'board' | 'ai'>('board');
  readonly search = signal('');
  readonly priority = signal('');
  readonly editor = signal<{ task: Task | null; column: Column } | null>(null);
  readonly error = signal('');
  readonly list = signal<Task[] | null>(null);
  readonly showDebug = import.meta.env.DEV;

  private readonly smartfront = inject(SmartfrontService);

  constructor() {
    bindBoardIntegration({
      state: () => this.board(),
      change: (transform) => this.change(transform),
      showBoard: (term) => {
        this.search.set(term);
        this.mode.set('board');
      },
      showList: (tasks) => this.list.set(tasks),
    });

    this.smartfront.context('app', () => ({
      today: new Date().toISOString().slice(0, 10),
      screen: this.mode(),
    }));
  }

  change(transform: (state: BoardState) => BoardState): void {
    this.board.update(transform);
    saveBoard(STORAGE_KEY, this.board());
  }

  open(task: Task | null = null, column: Column = 'todo'): void {
    this.error.set('');
    this.editor.set({ task, column });
  }

  save(input: TaskDraft): void {
    try {
      this.change((state) => putTask(state, input, this.editor()?.task?.id));
      this.editor.set(null);
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : String(cause));
    }
  }

  move({ id, column }: { id: string; column: Column }): void {
    this.change((state) => moveTask(state, id, column));
  }

  remove(id: string): void {
    if (!window.confirm(`Permanently delete ${id}?`)) {
      return;
    }
    this.change((state) => ({
      ...state,
      tasks: state.tasks.filter((task) => task.id !== id),
    }));
    this.editor.set(null);
  }

  reset(): void {
    if (window.confirm('Reset this demo board?')) {
      this.change(seedBoard);
    }
  }

  closeListBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.list.set(null);
    }
  }

  columnTitle(id: Column): string {
    return columns.find((column) => column.id === id)!.title;
  }
}

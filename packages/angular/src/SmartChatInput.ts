import { Component, DestroyRef, EventEmitter, Input, Output, inject, signal, type OnInit } from '@angular/core';
import { NgStyle } from '@angular/common';
import { createChatController, type ChatEvent, type ChatState, type SmartClient } from '@smartfront/core';
import { SmartfrontService } from './service';

@Component({
  selector: 'smart-chat', standalone: true, imports: [NgStyle],
  template: `<textarea [id]="inputId" [name]="name" [attr.aria-label]="ariaLabel" [placeholder]="placeholder" [rows]="rows"
    [class]="inputClass" [ngStyle]="inputStyle" [disabled]="disabled || state()?.busy" [required]="required"
    [value]="value" (input)="change($event)" (focus)="controller.previewContext(value)" (keydown)="key($event)"></textarea>`,
})
export class SmartChat implements OnInit {
  @Input() client?: SmartClient;
  @Input() value = '';
  @Input() placeholder = 'Type a message…';
  @Input() ariaLabel = 'Message';
  @Input() inputId = '';
  @Input() name = '';
  @Input() inputClass = '';
  @Input() inputStyle: Record<string, string> = {};
  @Input() rows = 1;
  @Input() disabled = false;
  @Input() required = false;
  @Input() submitOnEnter = true;
  @Output() readonly valueChange = new EventEmitter<string>();
  @Output() readonly sent = new EventEmitter<string>();
  @Output() readonly chatEvent = new EventEmitter<ChatEvent>();
  readonly state = signal<ChatState | null>(null);
  controller!: ReturnType<typeof createChatController>;
  private readonly service = inject(SmartfrontService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  ngOnInit(): void {
    const client = this.client ?? this.service?.client;
    if (!client) throw new Error('SmartChat needs provideSmartfront() or a client.');
    this.controller = createChatController(client); this.state.set(client.getState());
    this.destroyRef.onDestroy(client.subscribe(() => this.state.set(client.getState())));
    this.destroyRef.onDestroy(this.controller.subscribeEvents((event) => this.chatEvent.emit(event)));
  }
  change(event: Event): void { this.update((event.target as HTMLTextAreaElement).value); }
  private update(value: string): void { this.value = value; this.valueChange.emit(value); this.controller.scheduleContextPreview(value); }
  send(): void {
    const message = this.value.trim(); if (this.disabled || this.controller.getState().busy || !message) return;
    this.update(''); void this.controller.send(message); this.sent.emit(message);
  }
  key(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (this.submitOnEnter && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); this.send(); }
  }
}

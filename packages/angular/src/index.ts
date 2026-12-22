import { Component, DestroyRef, Input, inject, signal, afterEveryRender, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { VoiceController, type ChatItem } from '@smartfront/core';
import { injectStyles, operationResultText, type DebugTarget } from '@smartfront/ui';
import { ParameterFormView } from './ParameterForm';
import { ChatProgress, ContextStatus } from './ChatStatus';
import { ModalFocus } from './ModalFocus';
import { DebugLine, DebugModal } from './DebugInspector';
import { SmartfrontService } from './service';
export { ParameterFormView } from './ParameterForm';
export { SmartChat } from './SmartChatInput';
export { ChatProgress, ContextStatus } from './ChatStatus';
export { SmartfrontService, provideSmartfront, provideScopedSmartfront, type SmartfrontOptions, type SmartfrontOptionsInput } from './service';

type ActionItem = Extract<ChatItem, { kind: 'action' }>;
@Component({
  selector: 'smart-chat-panel', standalone: true, imports: [CommonModule, ModalFocus, DebugLine, DebugModal, ParameterFormView, ChatProgress, ContextStatus],
  template: `
    <section class="sf-chat" [attr.data-theme]="theme" [attr.data-position]="position">
      <header class="sf-header"><span class="sf-title"><strong>{{ title }}</strong><span [class]="'sf-guard sf-guard-' + service.state().guard">{{ service.state().guard === 'strict' ? 'Private text hidden from AI' : 'No guard: AI reads all text' }}</span></span><button type="button" class="sf-link" [disabled]="service.state().busy" (click)="service.client.reset()">New chat</button></header>
      <div #messages class="sf-messages" role="log" aria-live="polite" aria-label="Conversation">
        @if (!service.state().items.length) { <div class="sf-empty"><p>Hi! Tell me what you want to do.</p><div class="sf-suggestions">@for (starter of starters(); track starter) { <button type="button" class="sf-chip" (click)="suggest(starter)">{{ starter }}</button> }</div></div> }
        @for (item of service.state().items; track item.id) {
          @if (item.kind === 'action') {
            <div class="sf-row sf-row-assistant"><div class="sf-col"><div class="sf-action" [class]="'sf-action sf-action-' + item.status"><span class="sf-action-icon">{{ item.status === 'done' ? '✓' : '•' }}</span><span class="sf-action-body"><strong>{{ item.call.operation }}</strong><span class="sf-action-preview">{{ item.preview }}</span><span class="sf-action-args">{{ item.status.replaceAll('_', ' ') }}</span>
              @if (item.error) { <span role="alert">{{ item.error }}</span> }
              @if (item.result !== undefined) { <pre class="sf-operation-result">{{ resultText(item.result) }}</pre> }
              @if (item.status === 'awaiting_confirm' && !item.danger) {
                <span class="sf-confirm"><button type="button" class="sf-btn sf-btn-primary" (click)="service.client.confirm(item.id, true)">Confirm</button><button type="button" class="sf-btn" (click)="service.client.confirm(item.id, false)">Cancel</button></span>
              }
            </span></div>
            @if (showDebug && item.debug) { <smart-debug-line [rounds]="item.debug" (inspect)="inspect.set($event)" /> }
            </div></div>
          } @else {
            <div class="sf-row" [class.sf-row-user]="item.kind === 'user'" [class.sf-row-assistant]="item.kind !== 'user'"><div class="sf-col"><div class="sf-bubble" [class.sf-error]="item.kind === 'error'">{{ item.text }}
              @if (item.kind === 'assistant' && item.data !== undefined) { <pre class="sf-operation-result">{{ resultText(item.data) }}</pre> }
            </div>
            @if (showDebug && item.kind === 'assistant' && item.debug) { <smart-debug-line [rounds]="item.debug" (inspect)="inspect.set($event)" /> }
            </div></div>
          }
        }
        @if (service.state().busy) { <smart-chat-progress [activity]="service.state().activity" /> }
      </div>
      @if (service.state().parameterForm; as form) { <smart-parameter-form [form]="form" [client]="service.client" /> }
      <smart-context-status [state]="service.state()" [client]="service.client" />
      <form class="sf-composer" (submit)="submit($event)">
        <textarea aria-label="Message" placeholder="Type a message…" [value]="text()" (input)="draft($event)" (focus)="service.client.previewContext(text())" (keydown)="key($event)"></textarea>
        @if (voice) { <button type="button" class="sf-mic" [class.sf-mic-on]="speechState().listening" [attr.aria-pressed]="speechState().listening" aria-label="Voice input" [disabled]="!speechState().supported || service.state().busy" [title]="speechState().supported ? 'Voice input' : 'Voice input is not supported in this browser.'" (click)="toggleVoice()">{{ speechState().listening ? '●' : '🎙' }}</button> }
        <button type="submit" class="sf-send" aria-label="Send" [disabled]="service.state().busy || !text().trim()">↑</button>
      </form>
      @if (speechState().error) { <p class="sf-voice-error" role="alert">{{ speechState().error }}</p> }
      @if (service.state().busy) { <button type="button" class="sf-link" (click)="service.client.cancel()">Stop</button> }
      @if (risky(); as item) {
        <div class="sf-modal-backdrop"><form smartfrontModalFocus class="sf-modal sf-danger" role="alertdialog" aria-modal="true" aria-label="Confirm risky operation" (submit)="approve($event, item)" (keydown.escape)="decide(item, false)">
          <h3>Confirm a risky operation</h3><p>{{ item.preview }}</p><p aria-live="polite">{{ remaining(item) ? 'Wait ' + remaining(item) + 's' : 'You can confirm now.' }}</p>
          <label>Type {{ item.danger?.word }} to confirm<input [value]="typed()" [disabled]="remaining(item) > 0" autocomplete="off" (input)="typed.set(value($event))" /></label>
          <button type="button" (click)="decide(item, false)">Cancel</button><button type="submit" [disabled]="remaining(item) > 0 || !matches(item)">Confirm</button>
        </form></div>
      }
      @if (showDebug && inspect(); as target) { <smart-debug-modal [target]="target" (close)="inspect.set(null)" /> }
    </section>
  `,
})
export class SmartChatPanel {
  readonly resultText = operationResultText;
  @Input() title = 'Assistant';
  @Input() voice = false;
  @Input() theme: 'auto' | 'light' | 'dark' = 'auto';
  @Input() position: 'inline' | 'bottom-left' | 'bottom-right' = 'inline';
  @Input() showDebug = false;
  @Input() suggestions?: string[];
  @ViewChild('messages') messages?: ElementRef<HTMLElement>;
  readonly service = inject(SmartfrontService);
  readonly text = signal(''); readonly typed = signal(''); readonly now = signal(Date.now());
  readonly inspect = signal<DebugTarget | null>(null);
  private operations = signal(this.service.client.registry.getAvailableOperations());
  private speech = new VoiceController({ onText: (text) => this.text.set(text) });
  readonly speechState = signal(this.speech.getState());
  private lastItems?: readonly ChatItem[];
  private lastBusy?: boolean;
  constructor() {
    injectStyles();
    const off = this.speech.subscribe(() => this.speechState.set(this.speech.getState()));
    const offRegistry = this.service.client.registry.subscribe(() => this.operations.set(this.service.client.registry.getAvailableOperations()));
    afterEveryRender(() => this.scrollMessages());
    // Browser-only timer; server rendering must not hold an open timer.
    const timer = typeof window === 'undefined' ? null : setInterval(() => this.now.set(Date.now()), 250);
    inject(DestroyRef).onDestroy(() => { if (timer) clearInterval(timer); off(); offRegistry(); this.speech.destroy(); });
  }
  private scrollMessages(): void {
    const state = this.service.state();
    if (state.items === this.lastItems && state.busy === this.lastBusy) return;
    this.lastItems = state.items; this.lastBusy = state.busy;
    const element = this.messages?.nativeElement; if (element) element.scrollTop = element.scrollHeight;
  }
  value(event: Event): string { return (event.target as HTMLInputElement).value; }
  draft(event: Event): void { this.text.set(this.value(event)); this.service.client.scheduleContextPreview(this.text()); }
  risky(): ActionItem | undefined { return this.service.state().items.find((item): item is ActionItem => item.kind === 'action' && item.status === 'awaiting_confirm' && !!item.danger); }
  remaining(item: ActionItem): number { return Math.max(0, Math.ceil(((item.confirmAfter ?? this.now()) - this.now()) / 1000)); }
  matches(item: ActionItem): boolean { return this.typed().trim().toLowerCase() === item.danger?.word.toLowerCase(); }
  approve(event: Event, item: ActionItem): void { event.preventDefault(); this.decide(item, true); }
  decide(item: ActionItem, ok: boolean): void { if (this.service.client.confirm(item.id, ok, this.typed())) this.typed.set(''); }
  submit(event?: Event): void {
    event?.preventDefault(); const text = this.text(); if (!text.trim() || this.service.state().busy) return;
    this.speech.stop(); this.text.set(''); void this.service.client.send(text);
  }
  key(event: KeyboardEvent): void { if (event.key === 'Enter' && !event.shiftKey) this.submit(event); }
  toggleVoice(): void { if (this.speechState().listening) this.speech.stop(); else this.speech.start(this.text()); }
  starters(): string[] { return this.suggestions ?? this.operations().flatMap((operation) => operation.examples.slice(0, 1)).slice(0, 4); }
  suggest(text: string): void { this.text.set(text); this.submit(); }
}
export { freeText, defineOperation } from '@smartfront/core';
export { DebugLine, DebugModal } from './DebugInspector';

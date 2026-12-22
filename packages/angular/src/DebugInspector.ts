import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { buildDebugRound, type DebugTarget, type DebugTab, type DebugSection } from '@smartfront/ui';
import { ModalFocus } from './ModalFocus';

@Component({ selector: 'smart-debug-section', standalone: true, template: `
  <details class="sf-section" [open]="!section.collapsed"><summary><span>{{ section.title }}</span><button class="sf-copy" type="button" (click)="copy($event)">{{ copyState() }}</button></summary><pre class="sf-pre">{{ section.text }}</pre></details>
` })
export class DebugSectionView {
  @Input({ required: true }) section!: DebugSection;
  readonly copyState = signal('Copy');
  async copy(event: Event): Promise<void> {
    event.preventDefault();
    try { await navigator.clipboard.writeText(this.section.text); this.copyState.set('Copied'); }
    catch { this.copyState.set('Copy unavailable'); }
  }
}
@Component({ selector: 'smart-debug-line', standalone: true, template: `
  <div class="sf-debug">@for (round of models; track $index) {
    <div><span class="sf-debug-round">Round {{ $index + 1 }} · </span>
      <button type="button" title="Router request & response" (click)="open($index, 'router')">{{ round.routerLabel }}</button> ·
      <button type="button" title="LLM request & response" (click)="open($index, 'llm')">{{ round.llmLabel }}</button> ·
      <button type="button" title="Final response" (click)="open($index, 'response')">{{ round.model }}</button>
    </div>
  }</div>` })
export class DebugLine {
  private rawRounds: Record<string, unknown>[] = [];
  models: ReturnType<typeof buildDebugRound>[] = [];
  @Input({ required: true }) set rounds(value: Record<string, unknown>[]) { this.rawRounds = value; this.models = value.map(buildDebugRound); }
  @Output() inspect = new EventEmitter<DebugTarget>();
  open(round: number, tab: DebugTab): void { this.inspect.emit({ rounds: this.rawRounds, round, tab }); }
}
@Component({ selector: 'smart-debug-modal', standalone: true, imports: [DebugSectionView, ModalFocus], template: `
  <div class="sf-modal-backdrop" (mousedown)="backdrop($event)">
    <section smartfrontModalFocus class="sf-modal" role="dialog" aria-modal="true" aria-label="Request inspector" (keydown.escape)="escape($event)">
      <header class="sf-modal-header"><strong>Request inspector</strong><span class="sf-muted">Total {{ view().total }}</span><button type="button" class="sf-link" aria-label="Close inspector" (click)="close.emit()">Close</button></header>
      <nav class="sf-seg" aria-label="Conversation rounds">@for (entry of target.rounds; track $index) { <button type="button" [class.active]="$index === round()" [attr.aria-pressed]="$index === round()" (click)="round.set($index)">Round {{ $index + 1 }}</button> }</nav>
      <nav class="sf-tabs" aria-label="Diagnostic sections">@for (entry of view().tabs; track entry.id) { <button type="button" [class.active]="entry.id === tab()" [attr.aria-pressed]="entry.id === tab()" (click)="tab.set(entry.id)">{{ entry.label }}</button> }</nav>
      <div class="sf-modal-body">
        <dl class="sf-facts">@for (fact of panel().facts; track fact.label) { <div><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div> }</dl>
        <div class="sf-bars" aria-label="Router probabilities">@for (score of panel().scores; track score.name) { <div class="sf-bar"><span class="sf-bar-label" [title]="score.name">{{ score.name }}</span><span class="sf-bar-track"><span class="sf-bar-fill" [style.width.%]="score.probability * 100"></span></span><span class="sf-bar-value">{{ score.probability.toFixed(3) }}</span></div> }</div>
        @if (panel().notice) { <p class="sf-muted">{{ panel().notice }}</p> }
        @for (section of panel().sections; track section.title) { <smart-debug-section [section]="section" /> }
      </div>
    </section>
  </div>` })
export class DebugModal {
  private data = signal<DebugTarget>({ rounds: [], round: 0, tab: 'router' });
  @Input({ required: true }) set target(value: DebugTarget) { this.data.set(value); this.round.set(value.round); this.tab.set(value.tab); }
  get target(): DebugTarget { return this.data(); }
  @Output() close = new EventEmitter<void>();
  readonly round = signal(0); readonly tab = signal<DebugTab>('router');
  readonly view = computed(() => buildDebugRound(this.data().rounds[this.round()] ?? {}));
  readonly panel = computed(() => this.view().panels[this.tab()]);
  backdrop(event: MouseEvent): void { if (event.target === event.currentTarget) this.close.emit(); }
  escape(event: Event): void { event.stopPropagation(); this.close.emit(); }
}

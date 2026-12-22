import { Component, DestroyRef, Input, inject, type OnInit } from '@angular/core';
import { activityLabel, contextSummary, contextDetails, contextSelection, usageSummary, LARGE_CONTEXT_NOTICE, CONTEXT_ESTIMATE_NOTICE,
  type ChatState, type ChatActivity, type SmartClient } from '@smartfront/core';

@Component({
  selector: 'smart-chat-progress', standalone: true,
  template: `<div class="sf-progress" role="status">
    @if (activity !== 'confirming') { <span class="sf-thinking-spinner" aria-hidden="true">✳</span> }
    <span>{{ label(activity) }}</span>
  </div>`,
})
export class ChatProgress {
  @Input() activity: ChatActivity = null;
  readonly label = activityLabel;
}
@Component({
  selector: 'smart-context-status', standalone: true,
  template: `<div class="sf-context-status">
    <details><summary>{{ summary(state.contextEstimate) }}</summary><p>{{ estimateNotice }}</p>
      @if (state.contextEstimate; as estimate) {
        <p>{{ details(estimate) }}</p>
        <ul>@for (context of estimate.contexts; track context.name) { <li>{{ context.name }}: ~{{ context.estimatedTokens }} tokens</li> }</ul>
      }
      @if (state.usage.length) { <p>{{ selection(state.usage) }}</p> }
      <button type="button" class="sf-link" [disabled]="state.busy" (click)="client.previewContext()">Refresh context</button>
    </details>
    @if (state.contextEstimate?.large) { <p class="sf-context-warning" role="status">{{ largeNotice }}</p> }
    @if (state.contextError) { <p role="alert">Context unavailable: {{ state.contextError }}</p> }
    @if (truncated()) { <p class="sf-context-warning">App data exceeded the server context limit and was truncated.</p> }
    @if (state.usage.length) { <p class="sf-usage">{{ usage(state.usage) }}</p> }
  </div>`,
})
export class ContextStatus implements OnInit {
  @Input({ required: true }) state!: ChatState;
  @Input({ required: true }) client!: SmartClient;
  readonly summary = contextSummary; readonly details = contextDetails; readonly selection = contextSelection; readonly usage = usageSummary;
  readonly largeNotice = LARGE_CONTEXT_NOTICE; readonly estimateNotice = CONTEXT_ESTIMATE_NOTICE;
  private readonly destroyRef = inject(DestroyRef);
  ngOnInit(): void { if (typeof window !== 'undefined') this.destroyRef.onDestroy(this.client.observeContextPreview()); }
  truncated(): boolean { return this.state.usage.some((round) => round.context.truncated); }
}

import { useEffect } from 'react';
import { activityLabel, contextSummary, contextDetails, contextSelection, usageSummary, LARGE_CONTEXT_NOTICE, CONTEXT_ESTIMATE_NOTICE,
  type ChatState, type ChatActivity, type SmartClient } from '@smartfront/core';

export function ChatProgress({ activity }: { activity: ChatActivity }) {
  if (!activity) return null;
  return <div className="sf-progress" role="status">
    {activity !== 'confirming' && <span className="sf-thinking-spinner" aria-hidden="true">✳</span>}
    <span>{activityLabel(activity)}</span>
  </div>;
}
export function ContextStatus({ state, client }: { state: ChatState; client: SmartClient }) {
  useEffect(() => client.observeContextPreview(), [client]);
  const estimate = state.contextEstimate;
  return <div className="sf-context-status">
    <details>
      <summary>{contextSummary(estimate)}</summary>
      <p>{CONTEXT_ESTIMATE_NOTICE}</p>
      {estimate && <>
        <p>{contextDetails(estimate)}</p>
        <ul>{estimate.contexts.map((context) => <li key={context.name}>{context.name}: ~{context.estimatedTokens.toLocaleString('en-US')} tokens</li>)}</ul>
      </>}
      {state.usage.length > 0 && <p>{contextSelection(state.usage)}</p>}
      <button type="button" className="sf-link" disabled={state.busy} onClick={() => client.previewContext()}>Refresh context</button>
    </details>
    {estimate?.large && <p className="sf-context-warning" role="status">{LARGE_CONTEXT_NOTICE}</p>}
    {state.contextError && <p role="alert">Context unavailable: {state.contextError}</p>}
    {state.usage.some((usage) => usage.context.truncated) && <p className="sf-context-warning">App data exceeded the server context limit and was truncated.</p>}
    {state.usage.length > 0 && <p className="sf-usage">{usageSummary(state.usage)}</p>}
  </div>;
}

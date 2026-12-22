import { defineComponent, h, onMounted, onScopeDispose, type PropType } from 'vue';
import { activityLabel, contextSummary, contextDetails, contextSelection, usageSummary, LARGE_CONTEXT_NOTICE, CONTEXT_ESTIMATE_NOTICE,
  type ChatState, type SmartClient } from '@smartfront/core';

export const ChatStatus = defineComponent({
  props: { state: { type: Object as PropType<ChatState>, required: true }, client: { type: Object as PropType<SmartClient>, required: true } },
  setup(props) {
    let stop: (() => void) | undefined;
    onMounted(() => { stop = props.client.observeContextPreview(); }); onScopeDispose(() => stop?.());
    return () => {
      const { contextEstimate: estimate, usage } = props.state;
      return h('div', { class: 'sf-context-status' }, [
        h('details', [h('summary', contextSummary(estimate)), h('p', CONTEXT_ESTIMATE_NOTICE),
          estimate ? h('p', contextDetails(estimate)) : null,
          estimate ? h('ul', estimate.contexts.map((context) => h('li', { key: context.name }, `${context.name}: ~${context.estimatedTokens.toLocaleString('en-US')} tokens`))) : null,
          usage.length ? h('p', contextSelection(usage)) : null,
          h('button', { type: 'button', class: 'sf-link', disabled: props.state.busy, onClick: () => props.client.previewContext() }, 'Refresh context')]),
        estimate?.large ? h('p', { class: 'sf-context-warning', role: 'status' }, LARGE_CONTEXT_NOTICE) : null,
        props.state.contextError ? h('p', { role: 'alert' }, `Context unavailable: ${props.state.contextError}`) : null,
        usage.some((round) => round.context.truncated) ? h('p', { class: 'sf-context-warning' }, 'App data exceeded the server context limit and was truncated.') : null,
        usage.length ? h('p', { class: 'sf-usage' }, usageSummary(usage)) : null,
      ]);
    };
  },
});
export const ChatProgress = defineComponent({
  props: { label: { type: String, required: true }, confirming: Boolean },
  setup: (props) => () => h('div', { class: 'sf-progress', role: 'status' }, [
    !props.confirming ? h('span', { class: 'sf-thinking-spinner', 'aria-hidden': 'true' }, '✳') : null, h('span', props.label),
  ]),
});
export { activityLabel };

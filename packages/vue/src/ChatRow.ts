import { defineComponent, h, type PropType } from 'vue';
import { SmartClient, type ChatItem } from '@smartfront/core';
import { operationResultText, type DebugTarget } from '@smartfront/ui';
import { DebugLine } from './DebugInspector';
export const ChatRow = defineComponent({
  props: { item: { type: Object as PropType<ChatItem>, required: true }, client: { type: Object as PropType<SmartClient>, required: true }, showDebug: Boolean }, emits: ['inspect'],
  setup(props, { emit }) {
    function diagnostics() {
      const item = props.item;
      if (!props.showDebug || !('debug' in item) || !item.debug) return null;
      return h(DebugLine, { rounds: item.debug, onInspect: (target: DebugTarget) => emit('inspect', target) });
    }
    function action(item: Extract<ChatItem, { kind: 'action' }>) {
      return h('div', { class: `sf-action sf-action-${item.status}` }, [h('span', { class: 'sf-action-icon' }, item.status === 'done' ? '✓' : '•'),
        h('div', { class: 'sf-action-body' }, [h('strong', item.call.operation), h('span', { class: 'sf-action-preview' }, item.preview), h('span', { class: 'sf-action-args' }, item.status.replaceAll('_', ' ')),
          item.error ? h('span', { role: 'alert' }, item.error) : null,
          item.result !== undefined ? h('pre', { class: 'sf-operation-result' }, operationResultText(item.result)) : null,
          item.status === 'awaiting_confirm' && !item.danger ? h('span', { class: 'sf-confirm' }, [
            h('button', { type: 'button', class: 'sf-btn sf-btn-primary', onClick: () => props.client.confirm(item.id, true) }, 'Confirm'),
            h('button', { type: 'button', class: 'sf-btn', onClick: () => props.client.confirm(item.id, false) }, 'Cancel'),
          ]) : null,
        ]),
      ]);
    }
    return () => {
      const item = props.item;
      const bubble = item.kind === 'action' ? action(item) : h('div', { class: `sf-bubble${item.kind === 'error' ? ' sf-error' : ''}` }, [item.text,
        item.kind === 'assistant' && item.data !== undefined ? h('pre', { class: 'sf-operation-result' }, operationResultText(item.data)) : null]);
      return h('div', { class: `sf-row sf-row-${item.kind === 'user' ? 'user' : 'assistant'}` }, h('div', { class: 'sf-col' }, [bubble, diagnostics()]));
    };
  },
});

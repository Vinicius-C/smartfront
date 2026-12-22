import { defineComponent, h, onMounted, onScopeDispose, ref, computed, type PropType } from 'vue';
import { buildDebugRound, focusModal, trapModalFocus, type DebugTarget, type DebugTab, type DebugSection, type DebugPanel } from '@smartfront/ui';

function factList(panel: DebugPanel) {
  return h('dl', { class: 'sf-facts' }, panel.facts.map((fact) => h('div', { key: fact.label }, [h('dt', fact.label), h('dd', fact.value)])));
}
function scoreBars(panel: DebugPanel) {
  return h('div', { class: 'sf-bars', 'aria-label': 'Router probabilities' }, panel.scores.map((score) => h('div', { class: 'sf-bar', key: score.name }, [
    h('span', { class: 'sf-bar-label', title: score.name }, score.name),
    h('span', { class: 'sf-bar-track' }, h('span', { class: 'sf-bar-fill', style: { width: `${Math.max(0, Math.min(100, score.probability * 100))}%` } })),
    h('span', { class: 'sf-bar-value' }, score.probability.toFixed(3)),
  ])));
}
const Section = defineComponent({
  props: { section: { type: Object as PropType<DebugSection>, required: true } },
  setup(props) {
    const copyState = ref('Copy');
    async function copy(event: Event) {
      event.preventDefault();
      try { await navigator.clipboard.writeText(props.section.text); copyState.value = 'Copied'; }
      catch { copyState.value = 'Copy unavailable'; }
    }
    return () => h('details', { class: 'sf-section', open: !props.section.collapsed }, [
      h('summary', [h('span', props.section.title), h('button', { type: 'button', class: 'sf-copy', onClick: copy }, copyState.value)]),
      h('pre', { class: 'sf-pre' }, props.section.text),
    ]);
  },
});
export const DebugLine = defineComponent({
  props: { rounds: { type: Array as PropType<Record<string, unknown>[]>, required: true } }, emits: ['inspect'],
  setup(props, { emit }) {
    return () => h('div', { class: 'sf-debug' }, props.rounds.map((round, index) => {
      const view = buildDebugRound(round);
      const open = (tab: DebugTab) => emit('inspect', { rounds: props.rounds, round: index, tab } satisfies DebugTarget);
      return h('div', { key: index }, [
        h('span', { class: 'sf-debug-round' }, `Round ${index + 1} · `),
        h('button', { type: 'button', title: 'Router request & response', onClick: () => open('router') }, view.routerLabel), ' · ',
        h('button', { type: 'button', title: 'LLM request & response', onClick: () => open('llm') }, view.llmLabel), ' · ',
        h('button', { type: 'button', title: 'Final response', onClick: () => open('response') }, view.model),
      ]);
    }));
  },
});
export const DebugModal = defineComponent({
  props: { target: { type: Object as PropType<DebugTarget>, required: true } }, emits: ['close'],
  setup(props, { emit }) {
    const round = ref(props.target.round); const tab = ref(props.target.tab); const dialog = ref<HTMLElement>();
    const view = computed(() => buildDebugRound(props.target.rounds[round.value] ?? {}));
    const panel = computed(() => view.value.panels[tab.value]);
    onMounted(() => { if (dialog.value) { const restore = focusModal(dialog.value); onScopeDispose(restore); } });
    const close = () => emit('close');
    function keyboard(event: KeyboardEvent) { trapModalFocus(event); if (event.key === 'Escape') { event.stopPropagation(); close(); } }
    return () => h('div', { class: 'sf-modal-backdrop', onMousedown: (event: MouseEvent) => { if (event.target === event.currentTarget) close(); } }, [
      h('section', { ref: dialog, class: 'sf-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Request inspector', onKeydown: keyboard }, [
        h('header', { class: 'sf-modal-header' }, [h('strong', 'Request inspector'), h('span', { class: 'sf-muted' }, `Total ${view.value.total}`),
          h('button', { type: 'button', class: 'sf-link', 'aria-label': 'Close inspector', onClick: close }, 'Close')]),
        h('nav', { class: 'sf-seg', 'aria-label': 'Conversation rounds' }, props.target.rounds.map((_, index) => h('button', { type: 'button', class: index === round.value ? 'active' : '', 'aria-pressed': index === round.value, onClick: () => { round.value = index; } }, `Round ${index + 1}`))),
        h('nav', { class: 'sf-tabs', 'aria-label': 'Diagnostic sections' }, view.value.tabs.map((item) => h('button', { type: 'button', class: item.id === tab.value ? 'active' : '', 'aria-pressed': item.id === tab.value, onClick: () => { tab.value = item.id; } }, item.label))),
        h('div', { class: 'sf-modal-body' }, [factList(panel.value), scoreBars(panel.value), panel.value.notice ? h('p', { class: 'sf-muted' }, panel.value.notice) : null,
          ...panel.value.sections.map((section) => h(Section, { key: `${round.value}:${tab.value}:${section.title}`, section }))]),
      ]),
    ]);
  },
});

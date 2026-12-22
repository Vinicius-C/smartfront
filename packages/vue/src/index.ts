import { defineComponent, h, inject, onMounted, onScopeDispose, provide, ref, shallowRef, watch, type App, type InjectionKey, type PropType } from 'vue';
import { SmartClient, createChatController, type ChatItem, type ContextScope, type OperationOptions, type OperationHandler, type ParameterSchema, type InferParams, type SmartClientOptions, type SmartModuleInput } from '@smartfront/core';
import { injectStyles, focusModal, trapModalFocus, type DebugTarget } from '@smartfront/ui';
import { DebugModal } from './DebugInspector';
import { ChatComposer } from './ChatComposer';
import { ChatRow } from './ChatRow';
import { ParameterFormView } from './ParameterForm';
import { ChatStatus, ChatProgress, activityLabel } from './ChatStatus';
import { createSmartChat } from './SmartChatInput';
const key: InjectionKey<SmartClient> = Symbol('smartfront');
export const Smartfront = {
  install(app: App, options: SmartClientOptions | { client: SmartClient; modules?: readonly SmartModuleInput[] }): void {
    const external = 'client' in options;
    const client = app.runWithContext(() => external ? options.client : new SmartClient(options));
    const off = external ? app.runWithContext(() => client.registerModules(options.modules ?? [])) : () => {};
    app.provide(key, client);
    app.onUnmount(() => { off(); if (!external) client.destroy(); });
  },
};
export function useSmartfrontClient(): SmartClient {
  const client = inject(key);
  if (!client) throw new Error('Install the Smartfront Vue plugin before registering operations.');
  return client;
}
export function useSmartfrontState() {
  const client = useSmartfrontClient(); const state = shallowRef(client.getServerSnapshot());
  onMounted(() => { state.value = client.getState(); });
  const off = client.subscribe(() => { state.value = client.getState(); }); onScopeDispose(off);
  return state;
}
export function useSmartOperation<const S extends ParameterSchema>(name: string, handler: OperationHandler<InferParams<S>>, options: OperationOptions<InferParams<S>> & { params: S }): void;
export function useSmartOperation<A = Record<string, unknown>>(name: string, handler: OperationHandler<A>, options?: OperationOptions<A>): void;
export function useSmartOperation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A> = {}): void {
  onScopeDispose(useSmartfrontClient().registerOperation(name, handler, options));
}
export function useSmartContext(name: string, getter: () => unknown, scope?: ContextScope): void {
  onScopeDispose(useSmartfrontClient().registerContext(name, getter, scope));
}
export function useSmartChat() {
  const client = useSmartfrontClient();
  return { ...createChatController(client), state: useSmartfrontState() };
}
type ActionItem = Extract<ChatItem, { kind: 'action' }>;
export const SmartChat = createSmartChat(key);
export const SmartChatPanel = defineComponent({
  name: 'SmartChatPanel',
  props: {
    endpoint: String, publishableKey: String, title: { type: String, default: 'Assistant' },
    voice: Boolean, voiceLang: String, theme: { type: String, default: 'auto' }, position: { type: String, default: 'inline' }, showDebug: Boolean,
    suggestions: Array as PropType<string[]>,
  },
  setup(props) {
    let client = inject(key, null);
    const owned = !client;
    if (client && props.endpoint) throw new Error('Configure endpoint on the Vue plugin.');
    if (!client) { if (!props.endpoint) throw new Error('Standalone SmartChatPanel needs endpoint.'); client = new SmartClient({ endpoint: props.endpoint, publishableKey: props.publishableKey }); }
    const instance = client; provide(key, instance);
    if (owned) onScopeDispose(() => instance.destroy());
    const state = shallowRef(instance.getServerSnapshot());
    onScopeDispose(instance.subscribe(() => { state.value = instance.getState(); }));
    const typed = ref(''); const now = ref(Date.now());
    const inspect = shallowRef<DebugTarget | null>(null);
    const messages = ref<HTMLElement>();
    const operations = shallowRef(instance.registry.getAvailableOperations());
    onScopeDispose(instance.registry.subscribe(() => { operations.value = instance.registry.getAvailableOperations(); }));
    watch(() => state.value.items, () => messages.value?.scrollTo?.({ top: messages.value.scrollHeight, behavior: 'smooth' }), { flush: 'post' });
    onMounted(() => {
      injectStyles(); state.value = instance.getState();
      const timer = setInterval(() => { now.value = Date.now(); }, 250); onScopeDispose(() => clearInterval(timer));
    });
    function inspector() {
      if (!props.showDebug || !inspect.value) return null;
      return h(DebugModal, { target: inspect.value, onClose: () => { inspect.value = null; } });
    }
    function title() {
      const guard = state.value.guard;
      return h('span', { class: 'sf-title' }, [h('strong', props.title), h('span', { class: `sf-guard sf-guard-${guard}` }, guard === 'strict' ? 'Private text hidden from AI' : 'No guard: AI reads all text')]);
    }
    function welcome() {
      const starters = props.suggestions ?? operations.value.flatMap((operation) => operation.examples.slice(0, 1)).slice(0, 4);
      return h('div', { class: 'sf-empty' }, [h('p', 'Hi! Tell me what you want to do.'), h('div', { class: 'sf-suggestions' }, starters.map((starter) => h('button', { type: 'button', class: 'sf-chip', onClick: () => { void instance.send(starter); } }, starter)))]);
    }
    let restoreFocus: (() => void) | undefined;
    function danger(item: ActionItem) {
      const remaining = Math.max(0, Math.ceil(((item.confirmAfter ?? Date.now()) - Math.max(now.value, Date.now())) / 1000));
      return h('div', { class: 'sf-modal-backdrop', key: item.id }, h('form', {
        class: 'sf-modal sf-danger', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Confirm risky operation',
        onVnodeMounted: (node) => { restoreFocus = focusModal(node.el as HTMLElement); },
        onVnodeUnmounted: () => restoreFocus?.(),
        onKeydown: (event: KeyboardEvent) => { trapModalFocus(event); if (event.key === 'Escape') instance.confirm(item.id, false); },
        onSubmit: (event: Event) => { event.preventDefault(); instance.confirm(item.id, true, typed.value); typed.value = ''; },
      }, [
        h('h3', 'Confirm a risky operation'), h('p', item.preview), h('p', { 'aria-live': 'polite' }, remaining ? `Wait ${remaining}s` : 'You can confirm now.'),
        h('label', [`Type ${item.danger!.word} to confirm`, h('input', { value: typed.value, disabled: remaining > 0, autocomplete: 'off', onInput: (event: Event) => { typed.value = (event.target as HTMLInputElement).value; } })]),
        h('button', { type: 'button', onClick: () => { instance.confirm(item.id, false); typed.value = ''; } }, 'Cancel'),
        h('button', { type: 'submit', disabled: remaining > 0 || typed.value.trim().toLowerCase() !== item.danger!.word.toLowerCase() }, 'Confirm'),
      ]));
    }
    return () => {
      const risky = state.value.items.find((item): item is ActionItem => item.kind === 'action' && item.status === 'awaiting_confirm' && !!item.danger);
      return h('section', { class: 'sf-chat', 'data-theme': props.theme, 'data-position': props.position }, [
        h('header', { class: 'sf-header' }, [title(), h('button', { type: 'button', class: 'sf-link', disabled: state.value.busy, onClick: () => instance.reset() }, 'New chat')]),
        h('div', { ref: messages, class: 'sf-messages', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation' }, [
          !state.value.items.length ? welcome() : null, ...state.value.items.map((item) => h(ChatRow, { key: item.id, item, client: instance, showDebug: props.showDebug, onInspect: (target: DebugTarget) => { inspect.value = target; } })),
          state.value.busy ? h(ChatProgress, { label: activityLabel(state.value.activity), confirming: state.value.activity === 'confirming' }) : null,
        ]),
        state.value.parameterForm ? h(ParameterFormView, { key: state.value.parameterForm.id, form: state.value.parameterForm, client: instance }) : null,
        h(ChatStatus, { state: state.value, client: instance }),
        h(ChatComposer, { client: instance, busy: state.value.busy, voice: props.voice, voiceLang: props.voiceLang }),
        risky ? danger(risky) : null,
        inspector(),
      ]);
    };
  },
});
export { freeText, defineOperation } from '@smartfront/core';
export { DebugLine, DebugModal } from './DebugInspector';
export { ParameterFormView } from './ParameterForm';
export { ChatStatus as ContextStatus, ChatProgress } from './ChatStatus';

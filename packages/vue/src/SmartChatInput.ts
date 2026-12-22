import { defineComponent, h, inject, mergeProps, onMounted, onScopeDispose, ref, shallowRef, type InjectionKey, type PropType } from 'vue';
import { createChatController, type ChatEvent, type SmartClient } from '@smartfront/core';

export function createSmartChat(key: InjectionKey<SmartClient>) {
  return defineComponent({
    name: 'SmartChat', inheritAttrs: false,
    props: {
      client: Object as PropType<SmartClient>, modelValue: { type: String, default: undefined },
      defaultValue: { type: String, default: '' }, disabled: Boolean, submitOnEnter: { type: Boolean, default: true },
    },
    emits: { 'update:modelValue': (value: string) => typeof value === 'string', send: (message: string) => typeof message === 'string', event: (event: ChatEvent) => !!event.type },
    setup(props, { attrs, emit, expose }) {
      const resolved = props.client ?? inject(key, null);
      if (!resolved) throw new Error('SmartChat needs the Smartfront plugin or a client.');
      const client = resolved;
      const state = shallowRef(client.getServerSnapshot()); const draft = ref(props.defaultValue); const input = ref<HTMLTextAreaElement>();
      onMounted(() => { state.value = client.getState(); });
      onScopeDispose(client.subscribe(() => { state.value = client.getState(); }));
      onScopeDispose(createChatController(client).subscribeEvents((event) => emit('event', event)));
      const text = () => props.modelValue ?? draft.value;
      function update(value: string) { draft.value = value; emit('update:modelValue', value); client.scheduleContextPreview(value); }
      function send() {
        const message = text().trim(); if (props.disabled || client.getState().busy || !message) return;
        update(''); void client.send(message); emit('send', message);
      }
      function keydown(event: KeyboardEvent) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
        if (props.submitOnEnter && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
      }
      expose({ send, focus: () => input.value?.focus() });
      return () => h('textarea', mergeProps({ 'aria-label': 'Message', placeholder: 'Type a message…', rows: 1 }, attrs, {
        ref: input,
        value: text(), disabled: props.disabled || state.value.busy,
        onInput: (event: Event) => update((event.target as HTMLTextAreaElement).value),
        onFocus: () => client.previewContext(text()), onKeydown: keydown,
      }));
    },
  });
}

import { defineComponent, h, onMounted, onScopeDispose, ref, shallowRef, watch, type PropType } from 'vue';
import { SmartClient, VoiceController } from '@smartfront/core';
export const ChatComposer = defineComponent({
  props: { client: { type: Object as PropType<SmartClient>, required: true }, busy: Boolean, voice: Boolean, voiceLang: String },
  setup(props) {
    const text = ref(''); const input = ref<HTMLTextAreaElement>();
    watch(text, (draft) => props.client.scheduleContextPreview(draft));
    const speech = new VoiceController({ lang: props.voiceLang, onText: (value) => { text.value = value; } });
    const voice = shallowRef({ ...speech.getState(), supported: false });
    onMounted(() => { voice.value = speech.getState(); });
    onScopeDispose(speech.subscribe(() => { voice.value = speech.getState(); })); onScopeDispose(() => speech.destroy());
    watch(() => props.busy, (busy) => { if (busy) speech.stop(); else input.value?.focus(); }, { flush: 'post' });
    function submit(event: Event) {
      event.preventDefault(); if (!text.value.trim() || props.busy) return;
      const message = text.value; speech.stop(); text.value = ''; void props.client.send(message);
    }
    function microphone() {
      if (!props.voice) return null;
      return h('button', { type: 'button', class: `sf-mic${voice.value.listening ? ' sf-mic-on' : ''}`, 'aria-label': 'Voice input', 'aria-pressed': voice.value.listening,
        disabled: !voice.value.supported || props.busy, title: voice.value.supported ? 'Voice input' : 'Voice input is not supported in this browser.',
        onClick: () => voice.value.listening ? speech.stop() : speech.start(text.value) }, voice.value.listening ? '●' : '🎙');
    }
    return () => h('div', { class: 'sf-compose-footer' }, [h('form', { class: 'sf-composer', onSubmit: submit }, [
      h('textarea', { ref: input, value: text.value, 'aria-label': 'Message', placeholder: 'Type a message…', onFocus: () => props.client.previewContext(text.value), onInput: (event: Event) => { text.value = (event.target as HTMLTextAreaElement).value; },
        onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.shiftKey) submit(event); } }), microphone(),
      h('button', { type: 'submit', class: 'sf-send', 'aria-label': 'Send', disabled: props.busy || !text.value.trim() }, '↑'),
    ]), voice.value.error ? h('p', { class: 'sf-voice-error', role: 'alert' }, voice.value.error) : null,
    props.busy ? h('button', { type: 'button', class: 'sf-link', onClick: () => props.client.cancel() }, 'Stop') : null]);
  },
});

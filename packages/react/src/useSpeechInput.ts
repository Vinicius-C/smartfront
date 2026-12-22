import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VoiceController, type VoiceOptions } from '@smartfront/core';
export type SpeechInputOptions = VoiceOptions;
export function useSpeechInput(options: SpeechInputOptions) {
  const callbacks = useRef(options); callbacks.current = options;
  const [controller] = useState(() => new VoiceController({ lang: options.lang,
    onText: (text) => callbacks.current.onText(text), onEnd: (text) => callbacks.current.onEnd?.(text) }));
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  useEffect(() => () => controller.destroy(), [controller]);
  return { ...state, start: (prefix?: string) => controller.start(prefix), stop: () => controller.stop() };
}

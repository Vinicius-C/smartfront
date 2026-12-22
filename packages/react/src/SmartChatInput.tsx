import { forwardRef, useEffect, useRef, useState, useSyncExternalStore, type TextareaHTMLAttributes } from 'react';
import { createChatController, type ChatEventListener, type SmartClient } from '@smartfront/core';

export interface SmartChatProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'defaultValue' | 'children'> {
  client?: SmartClient;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Notification after an accepted message starts sending. */
  onSend?: (message: string) => void;
  onEvent?: ChatEventListener;
  submitOnEnter?: boolean;
}
export const SmartChatInput = forwardRef<HTMLTextAreaElement, SmartChatProps & { client: SmartClient }>(function SmartChatInput({
  client, value, defaultValue = '', onValueChange, onSend, onEvent, submitOnEnter = true, onChange, onKeyDown, onFocus,
  disabled, ...attributes
}, ref) {
  const state = useSyncExternalStore(client.subscribe, client.getState, client.getServerSnapshot);
  const [draft, setDraft] = useState(defaultValue); const text = value ?? draft;
  const event = useRef(onEvent); event.current = onEvent;
  useEffect(() => createChatController(client).subscribeEvents((change) => event.current?.(change)), [client]);
  function update(next: string) {
    setDraft(next); onValueChange?.(next); client.scheduleContextPreview(next);
  }
  function send() {
    const message = text.trim();
    if (disabled || client.getState().busy || !message) return;
    update(''); void client.send(message); onSend?.(message);
  }
  return <textarea aria-label="Message" placeholder="Type a message…" rows={1} {...attributes} ref={ref}
    value={text} disabled={disabled || state.busy}
    onChange={(change) => { update(change.target.value); onChange?.(change); }}
    onFocus={(focus) => { client.previewContext(text); onFocus?.(focus); }}
    onKeyDown={(key) => {
      onKeyDown?.(key);
      if (key.defaultPrevented || key.nativeEvent.isComposing || key.keyCode === 229) return;
      if (submitOnEnter && key.key === 'Enter' && !key.shiftKey) { key.preventDefault(); send(); }
    }} />;
});

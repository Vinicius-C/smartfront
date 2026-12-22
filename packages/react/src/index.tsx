import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  forwardRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { SmartClient, createChatController, type ChatItem, type SmartClientOptions, type SmartfrontConfig } from '@smartfront/core';
import type { GuardMode } from '@smartfront/core';
import { type OperationOptions, type ParameterSchema, type InferParams } from '@smartfront/core';
import type { ContextScope, OperationMeta, OperationHandler } from '@smartfront/core';
import { DangerConfirm } from './DangerConfirm';
import { DebugLine, DebugModal, type InspectTarget } from './DebugInspector';
import { injectStyles, operationResultText } from '@smartfront/ui';
import { ParameterFormView } from './ParameterForm';
import { ChatProgress, ContextStatus } from './ChatStatus';
import { useSpeechInput } from './useSpeechInput';
import { formatArgs, humanize } from './util';
import { SmartChatInput, type SmartChatProps } from './SmartChatInput';
export type { SmartChatProps } from './SmartChatInput';

export type { ChatItem } from '@smartfront/core';
export { DebugLine, DebugModal, type InspectTarget, type DebugTab } from './DebugInspector';
export { DangerConfirm } from './DangerConfirm';
export { ParameterFormView } from './ParameterForm';
export { ChatProgress, ContextStatus } from './ChatStatus';
export { useSpeechInput, type SpeechInputOptions } from './useSpeechInput';
export { freeText, type GuardMode } from '@smartfront/core';
export type { OperationOptions } from '@smartfront/core';

const ClientContext = createContext<SmartClient | null>(null);

export interface SmartfrontProviderProps extends Partial<SmartClientOptions> {
  config?: SmartfrontConfig;
  /** Pass a pre-built client instead of options. */
  client?: SmartClient;
  children: ReactNode;
}

export function SmartfrontProvider({ client, config, children, ...props }: SmartfrontProviderProps) {
  const options = config ?? props;
  const [owned] = useState(() => {
    if (client) return null;
    if (!options.endpoint) throw new Error('SmartfrontProvider needs endpoint or client.');
    return new SmartClient({ ...options, endpoint: options.endpoint });
  });
  const instance = client ?? owned;
  if (!instance) throw new Error('An external client cannot be removed from its Provider.');
  const lifecycle = useRef(0);
  useEffect(() => {
    if (instance !== owned) return instance.registerModules(options.modules ?? []);
  }, [instance, owned, options.modules]);
  useEffect(() => {
    const generation = ++lifecycle.current;
    return () => {
      if (instance !== owned) return;
      // Strict Mode replays effects synchronously. Dispose only after a real unmount.
      queueMicrotask(() => { if (lifecycle.current === generation) owned?.destroy(); });
    };
  }, [instance, owned]);
  useEffect(() => { if (options.guard) instance.setGuard(options.guard); }, [instance, options.guard]);
  return <ClientContext.Provider value={instance}>{children}</ClientContext.Provider>;
}

export function useSmartfrontClient(): SmartClient {
  const client = useContext(ClientContext);
  if (!client) throw new Error('Wrap registrations in <SmartfrontProvider>.');
  return client;
}
export function useSmartfrontState() {
  const client = useSmartfrontClient();
  return useSyncExternalStore(client.subscribe, client.getState, client.getServerSnapshot);
}
export function useSmartOperation<const S extends ParameterSchema>(name: string, handler: OperationHandler<InferParams<S>>, options: OperationOptions<InferParams<S>> & { params: S }): void;
export function useSmartOperation<A = Record<string, unknown>>(name: string, handler: OperationHandler<A>, options?: OperationOptions<A>): void;
export function useSmartOperation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A> = {}): void {
  const client = useSmartfrontClient();
  const ref = useRef({ handler, preview: options.preview });
  ref.current = { handler, preview: options.preview };
  const key = JSON.stringify({ ...options, preview: undefined });
  useEffect(() => client.registerOperation(name, (args: A, calledBySmartFront = false, execution) => ref.current.handler(args, calledBySmartFront, execution), {
    ...JSON.parse(key), preview: (args: A) => ref.current.preview?.(args),
  }), [client, name, key]);
}
export function useSmartContext(name: string, value: unknown, scope?: ContextScope): void {
  const client = useSmartfrontClient();
  const ref = useRef(value); ref.current = value;
  const key = JSON.stringify(scope ?? {});
  useEffect(() => client.registerContext(name,
    () => typeof ref.current === 'function' ? ref.current() : ref.current, JSON.parse(key)), [client, name, key]);
}
export function useSmartChat() {
  const client = useSmartfrontClient();
  const state = useSmartfrontState();
  const controller = useMemo(() => createChatController(client), [client]);
  return { ...state, ...controller };
}
export function useAvailableOperations(): OperationMeta[] {
  const registry = useSmartfrontClient().registry;
  return useSyncExternalStore(registry.subscribe, registry.getAvailableOperations, registry.getAvailableOperations);
}

// ---------------------------------------------------------------------------
// <SmartChat /> is input-only; <SmartChatPanel /> opts into the complete UI.
// ---------------------------------------------------------------------------

export const SmartChat = forwardRef<HTMLTextAreaElement, SmartChatProps>(function SmartChat(props, ref) {
  const parent = useContext(ClientContext); const client = props.client ?? parent;
  if (!client) throw new Error('SmartChat needs a SmartfrontProvider or client.');
  return <SmartChatInput {...props} client={client} ref={ref} />;
});

export interface SmartChatPanelProps extends Partial<SmartClientOptions> {
  theme?: 'auto' | 'light' | 'dark';
  position?: 'inline' | 'bottom-right' | 'bottom-left';
  title?: string;
  welcome?: string;
  placeholder?: string;
  /** Starter prompts. Default: one `@example` from each available operation. */
  suggestions?: string[];
  className?: string;
  style?: CSSProperties;
  /** Show router/LLM diagnostics under each reply (needs `debug: true` on the server). */
  showDebug?: boolean;
  /**
   * Show a mic button for voice input (browser Web Speech API). Off by default: in Chrome and Edge
   * the audio is sent to the browser vendor's speech service.
   */
  voice?: boolean;
  /** Speech language, e.g. "pt-BR". Default: the browser's language. */
  voiceLang?: string;
  /** Send the message as soon as the user stops speaking. Default false (they can review it first). */
  voiceAutoSend?: boolean;
}

export function SmartChatPanel(props: SmartChatPanelProps) {
  const parent = useContext(ClientContext);
  if (parent && props.endpoint) throw new Error('Configure endpoint on the Provider, or render a standalone SmartChatPanel.');
  if (parent) return <SmartChatView {...props} />;
  if (!props.endpoint) throw new Error('Standalone SmartChatPanel needs endpoint.');
  return <SmartfrontProvider {...props}><SmartChatView {...props} /></SmartfrontProvider>;
}

function chatOptions({ theme = 'auto', position = 'inline', welcome = 'Hi! Tell me what you want to do.',
  placeholder = 'Type a message\u2026', showDebug = false, voice = false, voiceAutoSend = false, ...rest }: SmartChatPanelProps) {
  return { theme, position, welcome, placeholder, showDebug, voice, voiceAutoSend, ...rest };
}
function SmartChatView(props: SmartChatPanelProps) {
  const { title, theme, position, welcome, placeholder, suggestions, className, style,
    showDebug, voice, voiceLang, voiceAutoSend } = chatOptions(props);
  useInjectStyles();
  const state = useSmartChat();
  const { items, busy, guard, parameterForm, send, confirm, reset, cancel } = state;
  const client = useSmartfrontClient();
  // At most one action awaits confirmation at a time (actions run in order).
  const dangerItem = items.find(
    (i): i is Extract<ChatItem, { kind: 'action' }> => i.kind === 'action' && i.status === 'awaiting_confirm' && !!i.danger,
  );
  const operations = useAvailableOperations();
  const [inspect, setInspect] = useState<InspectTarget | null>(null);
  const closeInspect = useCallback(() => setInspect(null), []);
  const listRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight, behavior: mounted.current ? 'smooth' : 'auto' });
    mounted.current = true;
  }, [items, busy]);
  const composer = useComposer({ busy, send, voiceLang, voiceAutoSend });
  useEffect(() => { client.scheduleContextPreview(composer.text); }, [client, composer.text]);
  const { submit, speech } = composer;
  const starters = suggestions ?? operations.flatMap((uc) => uc.examples.slice(0, 1)).slice(0, 4);
  return (
    <div data-theme={theme} data-position={position} className={`sf-chat${className ? ' ' + className : ''}`} style={style}>
      <ChatHeader title={title} count={items.length} guard={guard} reset={reset} busy={busy} />

      <div className="sf-messages" ref={listRef} role="log" aria-live="polite" aria-label="Conversation">
        {items.length === 0 && (
          <div className="sf-empty">
            <p>{welcome}</p>
            {starters.length > 0 && (
              <div className="sf-suggestions">
                {starters.map((s) => (
                  <button type="button" key={s} className="sf-chip" onClick={() => submit(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {items.map((item) => (
          <ChatRow key={item.id} item={item} onConfirm={confirm} onInspect={showDebug ? setInspect : undefined} />
        ))}
        {busy && <ChatProgress activity={state.activity} />}
      </div>
      <ParameterFormView form={parameterForm} client={client} />
      <ContextStatus state={state} client={client} />
      <ChatComposer {...composer} busy={busy} voice={voice} placeholder={placeholder} onFocus={() => client.previewContext(composer.text)} />
      {busy && <button type="button" className="sf-link" onClick={cancel}>Stop</button>}
      {voice && speech.error && (
        <div className="sf-voice-error" role="alert">
          {speech.error}
        </div>
      )}

      {inspect && <DebugModal target={inspect} onClose={closeInspect} />}
      {dangerItem && <DangerConfirm key={dangerItem.id} item={dangerItem} onDecide={(ok, word) => confirm(dangerItem.id, ok, word)} />}
    </div>
  );
}

function useComposer({ busy, send, voiceLang, voiceAutoSend }: {
  busy: boolean; send: (text: string) => Promise<void>; voiceLang?: string; voiceAutoSend: boolean;
}) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [busy]);

  const submit = (value = text) => {
    if (!value.trim() || busy) return;
    if (speech.listening) {
      // Sending while listening: stop the mic, and don't let auto-send fire a second time.
      skipAutoSend.current = true;
      speech.stop();
    }
    setText('');
    void send(value);
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const skipAutoSend = useRef(false);
  const speech = useSpeechInput({
    lang: voiceLang,
    onText: setText,
    onEnd: (final) => {
      if (voiceAutoSend && !skipAutoSend.current && final.trim()) submitRef.current(final);
      skipAutoSend.current = false;
    },
  });

  // Keep the textarea sized to its content, also when voice input fills it.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }, [text]);

  return { text, setText, inputRef, submit, speech };
}
function ChatComposer({ text, setText, inputRef, submit, speech, busy, voice, placeholder, onFocus }: ReturnType<typeof useComposer> & {
  busy: boolean; voice: boolean; placeholder: string; onFocus: () => void;
}) {
  return (
    <form
      className="sf-composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        ref={inputRef}
        aria-label="Message"
        value={text}
        rows={1}
        placeholder={speech.listening ? 'Listening… click the mic to stop' : placeholder}
        onChange={(e) => setText(e.target.value)}
        onFocus={onFocus}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {voice && (
        <button
          type="button"
          className={`sf-mic${speech.listening ? ' sf-mic-on' : ''}`}
          onClick={() => (speech.listening ? speech.stop() : speech.start(text))}
          disabled={!speech.supported || busy}
          aria-pressed={speech.listening}
          aria-label={speech.listening ? 'Stop voice input' : 'Voice input'}
          title={
            !speech.supported
              ? "Voice input isn't supported in this browser"
              : speech.listening
                ? 'Stop listening'
                : 'Speak your message'
          }
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </button>
      )}
      <button type="submit" className="sf-send" disabled={busy || !text.trim()} aria-label="Send">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </form>
  );
}
function ChatHeader({ title, count, guard, reset, busy }: {
  title?: string; count: number; guard: GuardMode; reset: () => void; busy: boolean;
}) {
  return <>
      {(title || count > 0) && (
        <div className="sf-header">
          <span className="sf-title">
            {title}
            <span className={`sf-guard sf-guard-${guard}`} title={guard === 'strict' ? 'Text written by people (titles, names, notes) is never sent to the AI.' : 'The AI can read all text in the app. Text written by other people could try to manipulate it.'}>
              {guard === 'strict' ? 'Private text hidden from AI' : 'No guard: AI reads all text'}
            </span>
          </span>
          {count > 0 && (
            <button type="button" className="sf-link" onClick={reset} disabled={busy}>
              New chat
            </button>
          )}
        </div>
      )}
  </>;
}

function ChatRow({
  item,
  onConfirm,
  onInspect,
}: {
  item: ChatItem;
  onConfirm: (id: string, ok: boolean) => void;
  onInspect?: (target: InspectTarget) => void;
}) {
  if (item.kind === 'user') {
    return (
      <div className="sf-row sf-row-user">
        <div className="sf-bubble">{item.text}</div>
      </div>
    );
  }
  if (item.kind === 'assistant') {
    return (
      <div className="sf-row sf-row-assistant">
        <div className="sf-col">
          <div className="sf-bubble">
            <RichText text={item.text} />
            {item.data !== undefined && <pre className="sf-operation-result">{operationResultText(item.data)}</pre>}
          </div>
          {onInspect && item.debug && <DebugLine rounds={item.debug} onOpen={onInspect} />}
        </div>
      </div>
    );
  }
  if (item.kind === 'error') {
    return (
      <div className="sf-row sf-row-assistant">
        <div className="sf-bubble sf-error">{item.text}</div>
      </div>
    );
  }

  return <ActionRow item={item} onConfirm={onConfirm} onInspect={onInspect} />;
}
function ActionRow({ item, onConfirm, onInspect }: {
  item: Extract<ChatItem, { kind: 'action' }>;
  onConfirm: (id: string, ok: boolean) => void;
  onInspect?: (target: InspectTarget) => void;
}) {
  const { call, status, error } = item;
  const icon = { awaiting_confirm: '?', running: '', done: '✓', error: '!', cancelled: '–', skipped: '»' }[status];
  const args = formatArgs(call.args);
  return (
    <div className="sf-row sf-row-assistant">
      <div className="sf-col">
        <div className={`sf-action sf-action-${status}`}>
          <span className="sf-action-icon">{status === 'running' ? <span className="sf-spinner" /> : icon}</span>
          <span className="sf-action-body">
            <strong>{humanize(call.operation)}</strong>
            {item.preview && <span className="sf-action-preview">{item.preview}</span>}
            {item.result !== undefined && <pre className="sf-operation-result">{operationResultText(item.result)}</pre>}
            {args && <span className="sf-action-args">{args}</span>}
            {error && status === 'error' && <span className="sf-action-error">{error}</span>}
            {error && status === 'skipped' && <span className="sf-action-args">{error}</span>}
            <ActionApproval item={item} onConfirm={onConfirm} />
          </span>
        </div>
        {onInspect && item.debug && <DebugLine rounds={item.debug} onOpen={onInspect} />}
      </div>
    </div>
  );
}

function ActionApproval({ item, onConfirm }: {
  item: Extract<ChatItem, { kind: 'action' }>; onConfirm: (id: string, ok: boolean) => void;
}) {
  const { status } = item;
  return <>
            {status === 'awaiting_confirm' && item.danger && <span className="sf-action-args">Waiting for your confirmation…</span>}
            {status === 'awaiting_confirm' && !item.danger && (
              <span className="sf-confirm">
                <button type="button" className="sf-btn sf-btn-primary" onClick={() => onConfirm(item.id, true)}>
                  Confirm
                </button>
                <button type="button" className="sf-btn" onClick={() => onConfirm(item.id, false)}>
                  Cancel
                </button>
              </span>
            )}
  </>;
}

/** Minimal formatting: **bold**, `code`, line breaks and "- " bullets. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line);
        const content = inline(bullet ? line.replace(/^\s*[-*•]\s+/, '') : line);
        return bullet ? (
          <div key={i} className="sf-bullet">
            {content}
          </div>
        ) : (
          <div key={i}>{line ? content : ' '}</div>
        );
      })}
    </>
  );
}

function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    return part;
  });
}


function useInjectStyles() { useEffect(injectStyles, []); }

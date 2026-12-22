interface SpeechResult { readonly 0: { transcript: string } }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionCtor = new () => Recognition;
function recognition(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return;
  const browser = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}
export interface VoiceState { supported: boolean; listening: boolean; error: string | null }
export interface VoiceOptions { lang?: string; onText: (text: string) => void; onEnd?: (text: string) => void }
const errors: Record<string, string> = {
  'not-allowed': 'Microphone access was denied.', 'service-not-allowed': 'Voice input is blocked.',
  'audio-capture': 'No microphone was found.', network: 'Voice input needs an internet connection.',
};
export class VoiceController {
  private rec: Recognition | null = null;
  private text = '';
  private state: VoiceState = { supported: !!recognition(), listening: false, error: null };
  private listeners = new Set<() => void>();
  constructor(private options: VoiceOptions) {}
  getState = (): VoiceState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  start(prefix = ''): void {
    const Ctor = recognition();
    if (!Ctor || this.rec) return;
    const rec = new Ctor();
    this.rec = rec; this.text = prefix;
    rec.lang = this.options.lang ?? (typeof navigator === 'undefined' ? 'en-US' : navigator.language);
    rec.continuous = true; rec.interimResults = true;
    rec.onresult = (event) => {
      const heard = Array.from(event.results, (r) => r[0].transcript).join('').trim();
      this.text = (prefix.trim() ? prefix.trimEnd() + ' ' : '') + heard;
      this.options.onText(this.text);
    };
    rec.onerror = ({ error }) => { if (!['aborted', 'no-speech'].includes(error)) this.update({ error: errors[error] ?? `Voice input failed (${error}).` }); };
    rec.onend = () => { this.rec = null; this.update({ listening: false }); this.options.onEnd?.(this.text); };
    try { rec.start(); this.update({ listening: true, error: null }); }
    catch (error) { this.rec = null; this.update({ error: error instanceof Error ? error.message : String(error) }); }
  }
  stop(): void { this.rec?.stop(); }
  destroy(): void {
    if (this.rec) { this.rec.onend = null; this.rec.onresult = null; this.rec.onerror = null; this.rec.abort(); }
    this.rec = null; this.listeners.clear(); this.state = { ...this.state, listening: false };
  }
  private update(patch: Partial<VoiceState>): void { this.state = { ...this.state, ...patch }; for (const fn of this.listeners) fn(); }
}

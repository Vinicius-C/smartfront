// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { VoiceController } from '../packages/core/src';
afterEach(() => { delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition; });
class Recognition {
  static last: Recognition; lang = ''; continuous = false; interimResults = false;
  onresult: ((event: { results: { 0: { transcript: string } }[] }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null; onend: (() => void) | null = null;
  constructor() { Recognition.last = this; }
  start() {} stop() { this.onend?.(); } abort() { this.onend?.(); }
}
it('uses the shared voice controller with prefixes, errors and disposal', () => {
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = Recognition;
  const onText = vi.fn(); const onEnd = vi.fn(); const notify = vi.fn();
  const controller = new VoiceController({ lang: 'pt-BR', onText, onEnd }); controller.subscribe(notify);
  controller.start('Please'); expect(Recognition.last.lang).toBe('pt-BR'); expect(controller.getState().listening).toBe(true);
  Recognition.last.onresult?.({ results: [{ 0: { transcript: 'buy milk' } }] }); expect(onText).toHaveBeenCalledWith('Please buy milk');
  Recognition.last.onerror?.({ error: 'not-allowed' }); expect(controller.getState().error).toContain('denied');
  controller.stop(); expect(onEnd).toHaveBeenCalledWith('Please buy milk'); controller.start(); controller.destroy();
  expect(Recognition.last.onend).toBeNull(); expect(controller.getState().listening).toBe(false); expect(notify).toHaveBeenCalled();
});
it('falls back when speech recognition is unsupported', () => {
  const controller = new VoiceController({ onText: () => {} }); controller.start(); expect(controller.getState().supported).toBe(false); controller.destroy();
});

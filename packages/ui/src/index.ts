import { STYLES } from './styles';
export { STYLES };
export * from './debug';
export { operationResultText } from './result';
export function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('smartfront-styles')) return;
  const style = document.createElement('style');
  style.id = 'smartfront-styles';
  style.textContent = STYLES;
  document.head.prepend(style);
}
export function trapModalFocus(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'currentTarget' | 'preventDefault'>): void {
  if (event.key !== 'Tab') return;
  const dialog = event.currentTarget as HTMLElement;
  const controls = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')];
  const first = controls[0]; const last = controls[controls.length - 1];
  if (!first) return;
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}
export function focusModal(dialog: HTMLElement): () => void {
  const previous = document.activeElement as HTMLElement | null;
  dialog.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled)')?.focus();
  return () => { if (previous?.isConnected) previous.focus(); };
}

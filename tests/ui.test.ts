// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { injectStyles, focusModal, trapModalFocus, operationResultText } from '../packages/ui/src';
it('formats local operation results as plain text, including values outside JSON', () => {
  expect(operationResultText(undefined)).toBe(''); expect(operationResultText('Saved')).toBe('Saved');
  expect(operationResultText({ saved: true })).toContain('"saved": true'); expect(operationResultText(1n)).toBe('1');
});
it('injects shared styles once and manages modal keyboard focus', () => {
  injectStyles(); injectStyles(); expect(document.querySelectorAll('#smartfront-styles')).toHaveLength(1);
  const previous = document.createElement('button'); document.body.append(previous); previous.focus();
  const dialog = document.createElement('form'); dialog.innerHTML = '<button>Cancel</button><input><button>Confirm</button>'; document.body.append(dialog);
  const restore = focusModal(dialog); const controls = dialog.querySelectorAll('button'); expect(document.activeElement).toBe(controls[0]);
  dialog.addEventListener('keydown', trapModalFocus); controls[1].focus(); dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); expect(document.activeElement).toBe(controls[0]);
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); expect(document.activeElement).toBe(controls[1]);
  restore(); expect(document.activeElement).toBe(previous); previous.remove(); dialog.remove();
});

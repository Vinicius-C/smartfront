import { useEffect, useRef, useState } from 'react';
import { focusModal, trapModalFocus } from '@smartfront/ui';
import type { ChatItem } from '@smartfront/core';
import { formatArgs, humanize } from './util';

type ActionItem = Extract<ChatItem, { kind: 'action' }>;

/**
 * Confirmation for `@danger` operations. It is deliberately slow: the user must read what will
 * happen (the browser-side preview, which can show text the AI never saw), wait a few seconds,
 * then type a word. This way an action the AI was tricked into proposing can't be approved by
 * reflex.
 */
export function DangerConfirm({ item, onDecide }: { item: ActionItem; onDecide: (ok: boolean, word?: string) => void }) {
  const { word, wait } = item.danger!;
  const [remaining, setRemaining] = useState(wait);
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  useEffect(() => dialogRef.current ? focusModal(dialogRef.current) : undefined, []);
  const ready = remaining <= 0;
  const matches = typed.trim().toLowerCase() === word.toLowerCase();

  // Measured against a fixed deadline, so throttled timers (background tabs) can't shorten the wait.
  useEffect(() => {
    const deadline = item.confirmAfter ?? Date.now() + wait * 1000;
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [wait, item.confirmAfter]);

  useEffect(() => {
    if (ready) inputRef.current?.focus();
  }, [ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDecide(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDecide]);

  return (
    <div className="sf-modal-backdrop">
      <form
        className="sf-modal sf-danger"
        ref={dialogRef}
        aria-modal="true"
        onKeyDown={trapModalFocus}
        role="alertdialog"
        aria-labelledby={`${item.id}-title`}
        aria-describedby={`${item.id}-summary`}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && matches) onDecide(true, typed);
        }}
      >
        <header className="sf-danger-header">
          <span className="sf-danger-icon" aria-hidden>!</span>
          <div>
            <strong id={`${item.id}-title`}>Confirm a risky action</strong>
            <div className="sf-muted">The assistant wants to run: {humanize(item.call.operation)}</div>
          </div>
        </header>

        <div className="sf-danger-body">
          <OperationSummary item={item} />

          <div className="sf-danger-wait" aria-live="polite">
            <span className="sf-danger-track">
              <span className="sf-danger-fill" style={{ width: `${wait ? ((wait - remaining) / wait) * 100 : 100}%` }} />
            </span>
            <span className="sf-small">{ready ? 'You can confirm now.' : `You can confirm in ${remaining}s…`}</span>
          </div>

          <label className="sf-danger-label">
            Type <strong>{word}</strong> to confirm
            <input
              ref={inputRef}
              value={typed}
              disabled={!ready}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={typed !== '' && !matches}
            />
          </label>
        </div>

        <footer className="sf-danger-footer">
          <button type="button" className="sf-btn" onClick={() => onDecide(false)}>
            Cancel
          </button>
          <button type="submit" className="sf-btn sf-btn-danger" disabled={!ready || !matches}>
            {humanize(item.call.operation)}
          </button>
        </footer>
      </form>
    </div>
  );
}

function OperationSummary({ item }: { item: ActionItem }) {
  const args = formatArgs(item.call.args);
  return (
    <>
      <p className="sf-danger-lead">Read carefully. This can't be undone.</p>
      <div className="sf-danger-summary" id={`${item.id}-summary`}>
        {item.preview ?? 'No summary is available for this action. Check the details below.'}
      </div>
      {args && (
        <p className="sf-small sf-muted">
          Details: <code>{args}</code>
        </p>
      )}
    </>
  );
}

import { GuardToggle } from './GuardToggle';

export type Mode = 'normal' | 'ai';

interface HeaderProps {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
}

export function Header({ mode, onModeChange }: HeaderProps) {
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-logo" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="brand-name">Smartfront Kanban</span>
        <span className="framework-badge">React</span>
      </div>

      <div className="header-right">
        {mode === 'ai' && <GuardToggle />}
        <div className="mode-switch" role="tablist" aria-label="View mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'normal'}
            className={mode === 'normal' ? 'active' : ''}
            onClick={() => onModeChange('normal')}
          >
            Board
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ai'}
            className={mode === 'ai' ? 'active' : ''}
            onClick={() => onModeChange('ai')}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden>
              <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" />
            </svg>
            AI mode
          </button>
        </div>
      </div>
    </header>
  );
}

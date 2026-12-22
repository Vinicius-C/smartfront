import type { GuardMode } from '@smartfront/core';
import { useSmartChat } from '@smartfront/react';

const STORAGE_KEY = 'kanban-guard';

export function loadGuard(): GuardMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'no-guard' ? 'no-guard' : 'strict';
  } catch {
    return 'strict';
  }
}

/** Demo-only switch between the two guard modes. Switching starts a new chat. */
export function GuardToggle() {
  const { guard, setGuard } = useSmartChat();

  const handleChange = (mode: GuardMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
    setGuard(mode);
  };

  return (
    <label className="guard-toggle" title="What the AI may read. Switching starts a new chat.">
      <span>AI can read</span>
      <select value={guard} onChange={(e) => handleChange(e.target.value as GuardMode)}>
        <option value="strict">IDs and fixed fields (strict)</option>
        <option value="no-guard">All text (no guard)</option>
      </select>
    </label>
  );
}

import { useState } from 'react';
import { freeText } from '@smartfront/core';
import { SmartChatPanel, useSmartContext } from '@smartfront/react';
import type { TaskQuery } from './board/query';
import { useViewIntegration } from './smartfront/useViewIntegration';
import { Board } from './components/Board';
import { Header, type Mode } from './components/Header';
import { TaskListModal } from './components/TaskListModal';

export function App() {
  const [mode, setMode] = useState<Mode>('normal');
  const [search, setSearch] = useState('');
  // Opened by the AI (listTasks); lives here so it shows over either mode.
  const [listQuery, setListQuery] = useState<TaskQuery | null>(null);

  // Registered here (always mounted) so the AI keeps its operations while the board is hidden.
  useViewIntegration({
    showBoard: (term) => {
      setSearch(term ?? '');
      setMode('normal');
    },
    showList: setListQuery,
  });

  // Global context: small, always useful, sent with every message.
  useSmartContext('app', () => ({
    today: `${new Date().toISOString().slice(0, 10)} (${new Date().toLocaleDateString('en-US', {
      weekday: 'long',
    })})`,
    screen: mode === 'ai' ? 'chat' : 'board',
  }));

  // Per-action context: only view operations need to know what the user is looking at
  // (e.g. "now sort that list by due date"). Text filters remain wrapped as free text.
  useSmartContext(
    'view',
    () => ({
      boardSearch: freeText(search),
      openList: listQuery && {
        ...listQuery,
        text: freeText(listQuery.text),
        assignee: freeText(listQuery.assignee),
        tag: freeText(listQuery.tag),
      },
    }),
    { operations: ['listTasks', 'showBoard'] },
  );

  return (
    <div className="app">
      <Header mode={mode} onModeChange={setMode} />
      <main className="main">
        {mode === 'normal' ? (
          <Board search={search} onSearchChange={setSearch} />
        ) : (
          <section className="chat-stage">
            <div className="demo-chat-shell">
              <SmartChatPanel
                title="Board assistant"
                welcome="Hi! I can create, update, move and delete tasks, or answer questions about the board."
                placeholder="e.g. Add a high priority task to review the PR for Ana"
                showDebug={import.meta.env.DEV}
                voice
              />
            </div>
          </section>
        )}
      </main>
      {listQuery && (
        <TaskListModal
          query={listQuery}
          onChange={setListQuery}
          onClose={() => setListQuery(null)}
        />
      )}
    </div>
  );
}

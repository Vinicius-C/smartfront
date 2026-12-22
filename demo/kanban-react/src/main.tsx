import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SmartfrontProvider } from '@smartfront/react';
import { App } from './App';
import config from './smartfront/smartfront.config';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* /v1 is proxied to the backend by vite.config.ts.
        persist="local" keeps the conversation across reloads, like the board itself. */}
    <SmartfrontProvider config={config}>
      <App />
    </SmartfrontProvider>
  </StrictMode>,
);

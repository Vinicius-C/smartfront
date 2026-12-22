# Kanban demos and request diagnostics

Build the workspace with `npm run build`, then start the backend with `npm run dev -w @smartfront/backend`. Run Vue with `npm run dev -w @smartfront/kanban-vue` (5174) or Angular with `npm run dev -w @smartfront/kanban-angular` (5175).

Both demos use the React board design: three columns, priority badges, tags, assignees, overdue dates, search, priority filtering, task creation/editing, drag/drop and accessible column selectors. Each board persists independently. Vue uses Pinia; Angular uses Signals. Shared operation metadata and domain helpers live in `demo/demo-shared`; registrations call the native store's actions.

Switch to **AI mode** to use the board assistant. Example prompts include “Move T-4 to done”, “Create a task called Review SDK”, “Find login tasks” and “List overdue tasks”. Free-text fields are hidden from the model in strict mode; browser search finds their IDs. Deletion requires the shared core's delay and typed confirmation.

Set `SMARTFRONT_DEBUG=true` in `demo/server/.env` and restart the backend. The demos enable `showDebug` in development. Diagnostic controls appear below assistant replies and operation chips, including direct Jev operations that have no assistant reply.

- **Router · Jev:** routing mode, intent, timing, probabilities, schema/context selection, intent request and response, parameter extraction request and response, and direct-operation guesses.
- **LLM:** each attempt's model, timing, token usage, full message history, complete request, retry feedback, reasoning, answer and raw provider response. Direct operations show why no model call was needed.
- **Response:** the final response returned to the browser.

Use **Round 1**, **Round 2**, etc. to inspect follow-up calls. Sections expand separately and have a Copy button. Escape or the Close button dismisses the dialog and restores keyboard focus. Missing optional provider fields are omitted; unavailable clipboard access is reported in the panel.

Diagnostics are a development feature and can contain complete prompts, application context and provider responses. Production demo builds hide the inspector; keep backend diagnostics disabled in production. `showDebug` controls display, while `SMARTFRONT_DEBUG` controls whether the backend includes these details.

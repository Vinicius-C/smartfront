/** Default chat styles. Override the --sf-* variables (or any .sf-* class) from your own CSS. */
export const STYLES = `
.sf-chat {
  --sf-accent: #4f46e5;
  --sf-accent-text: #fff;
  --sf-bg: #ffffff;
  --sf-surface: #f4f4f6;
  --sf-text: #18181b;
  --sf-muted: #71717a;
  --sf-border: #e4e4e7;
  --sf-danger: #dc2626;
  --sf-success: #16a34a;
  --sf-radius: 16px;
  display: flex; flex-direction: column; height: 100%; min-height: 0;
  background: var(--sf-bg); color: var(--sf-text);
  font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
.sf-chat * { box-sizing: border-box; }
.sf-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--sf-border); }
.sf-title { font-weight: 600; }
.sf-link { background: none; border: 0; color: var(--sf-accent); cursor: pointer; font: inherit; font-size: 13px; padding: 4px 8px; border-radius: 8px; }
.sf-link:hover { background: var(--sf-surface); }
.sf-link:disabled { opacity: .5; cursor: default; }
.sf-messages { flex: 1; overflow-y: auto; padding: 20px 16px; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.sf-empty { margin: auto; text-align: center; max-width: 520px; color: var(--sf-muted); }
.sf-empty p { font-size: 17px; color: var(--sf-text); margin: 0 0 16px; }
.sf-suggestions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.sf-chip { border: 1px solid var(--sf-border); background: var(--sf-bg); color: var(--sf-text); border-radius: 999px; padding: 7px 14px; font: inherit; font-size: 13px; cursor: pointer; transition: border-color .15s, background .15s; }
.sf-chip:hover { border-color: var(--sf-accent); background: var(--sf-surface); }
.sf-row { display: flex; }
.sf-row-user { justify-content: flex-end; }
.sf-bubble { max-width: min(80%, 640px); padding: 10px 14px; border-radius: var(--sf-radius); background: var(--sf-surface); white-space: pre-wrap; overflow-wrap: anywhere; }
.sf-row-user .sf-bubble { background: var(--sf-accent); color: var(--sf-accent-text); border-bottom-right-radius: 6px; }
.sf-row-assistant .sf-bubble { border-bottom-left-radius: 6px; }
.sf-col { display: flex; flex-direction: column; gap: 3px; max-width: min(80%, 640px); }
.sf-col .sf-bubble, .sf-col .sf-action { max-width: 100%; align-self: flex-start; }
.sf-debug { font: 11px/1.5 ui-monospace, Menlo, Consolas, monospace; color: var(--sf-muted); padding-left: 4px; }
.sf-debug button { font: inherit; color: inherit; background: none; border: 0; padding: 0 2px; margin: 0 -2px; border-radius: 4px; cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
.sf-debug button:hover { color: var(--sf-accent); background: var(--sf-surface); }
.sf-debug-round { opacity: .7; }
.sf-muted { color: var(--sf-muted); font-weight: 400; }
.sf-small { font-size: 13px; margin: 0; }
.sf-modal-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(15, 18, 30, .45); display: grid; place-items: center; padding: 16px; }
.sf-modal { width: min(960px, 100%); max-height: min(88vh, 100%); display: flex; flex-direction: column; background: var(--sf-bg); color: var(--sf-text); border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.25); overflow: hidden; font-size: 14px; }
.sf-modal-header { display: flex; flex: none; align-items: center; gap: 12px; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--sf-border); }
.sf-seg { display: inline-flex; background: var(--sf-surface); border-radius: 8px; padding: 2px; }
.sf-seg button { border: 0; background: none; font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 6px; cursor: pointer; color: var(--sf-muted); }
.sf-seg button.active { background: var(--sf-bg); color: var(--sf-text); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.sf-tabs { display: flex; flex: none; gap: 4px; padding: 0 12px; border-bottom: 1px solid var(--sf-border); overflow-x: auto; overflow-y: hidden; }
.sf-tabs button { border: 0; background: none; font: inherit; font-size: 13px; padding: 10px 10px 8px; cursor: pointer; color: var(--sf-muted); border-bottom: 2px solid transparent; white-space: nowrap; }
.sf-tabs button.active { color: var(--sf-text); border-bottom-color: var(--sf-accent); font-weight: 600; }
.sf-modal > .sf-seg { flex: none; padding: 6px 12px; border-radius:0; }
.sf-modal-body { flex: 1; min-height: 0; overflow: auto; padding: 14px 16px 20px; display: flex; flex-direction: column; gap: 12px; }
.sf-modal-body > * { flex-shrink:0; }
.sf-facts { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
.sf-facts div { background: var(--sf-surface); border-radius: 8px; padding: 6px 10px; }
.sf-facts dt { font-size: 11px; color: var(--sf-muted); }
.sf-facts dd { margin: 0; font: 13px ui-monospace, Menlo, Consolas, monospace; }
.sf-alert { background: color-mix(in srgb, var(--sf-danger) 10%, var(--sf-bg)); color: var(--sf-danger); padding: 8px 12px; border-radius: 8px; font-size: 13px; }
.sf-section { border: 1px solid var(--sf-border); border-radius: 10px; padding: 0 12px; }
.sf-section > summary { display: flex; align-items: center; justify-content: space-between; padding: 9px 0; cursor: pointer; font-weight: 600; font-size: 13px; }
.sf-section[open] > summary { border-bottom: 1px solid var(--sf-border); margin-bottom: 10px; }
.sf-section > :last-child { margin-bottom: 12px; }
.sf-copy { font: inherit; font-size: 12px; font-weight: 500; border: 1px solid var(--sf-border); background: var(--sf-bg); color: var(--sf-text); border-radius: 6px; padding: 2px 8px; cursor: pointer; }
.sf-pre { margin: 0; font: 12px/1.5 ui-monospace, Menlo, Consolas, monospace; background: var(--sf-surface); border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 420px; overflow: auto; }
.sf-msg { margin-bottom: 8px; }
.sf-msg > summary { cursor: pointer; font-size: 12px; padding: 2px 0 6px; }
.sf-msg pre { margin: 0; font: 12px/1.5 ui-monospace, Menlo, Consolas, monospace; background: var(--sf-surface); border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 360px; overflow: auto; }
.sf-role { font: 600 11px ui-monospace, Menlo, Consolas, monospace; text-transform: uppercase; padding: 1px 6px; border-radius: 4px; background: var(--sf-surface); }
.sf-role-system { color: #a16207; }
.sf-role-user { color: var(--sf-accent); }
.sf-role-assistant { color: var(--sf-success); }
.sf-call h3 { font-size: 14px; margin: 4px 0 10px; }
.sf-call { display: flex; flex-direction: column; gap: 10px; }
.sf-call + .sf-call { border-top: 1px dashed var(--sf-border); padding-top: 12px; }
.sf-bars { display: flex; flex-direction: column; gap: 4px; }
.sf-bar { display: grid; grid-template-columns: minmax(90px, 160px) 1fr 52px; gap: 10px; align-items: center; font-size: 12px; }
.sf-bar-label { font-family: ui-monospace, Menlo, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sf-bar-track { height: 8px; background: var(--sf-surface); border-radius: 4px; overflow: hidden; }
.sf-bar-fill { display: block; height: 100%; background: var(--sf-accent); border-radius: 4px; }
.sf-bar-value { text-align: right; font-family: ui-monospace, Menlo, Consolas, monospace; color: var(--sf-muted); }
.sf-bubble code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .9em; background: rgba(127,127,127,.15); padding: 1px 5px; border-radius: 5px; }
.sf-bullet { padding-left: 14px; position: relative; }
.sf-bullet::before { content: "•"; position: absolute; left: 2px; }
.sf-error { background: color-mix(in srgb, var(--sf-danger) 10%, var(--sf-bg)); color: var(--sf-danger); }
.sf-action { display: flex; gap: 10px; align-items: flex-start; max-width: min(80%, 640px); padding: 8px 12px; border: 1px solid var(--sf-border); border-radius: 12px; font-size: 13px; background: var(--sf-bg); }
.sf-action-icon { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; background: var(--sf-surface); color: var(--sf-muted); }
.sf-action-done .sf-action-icon { background: color-mix(in srgb, var(--sf-success) 15%, var(--sf-bg)); color: var(--sf-success); }
.sf-action-error .sf-action-icon { background: color-mix(in srgb, var(--sf-danger) 15%, var(--sf-bg)); color: var(--sf-danger); }
.sf-action-awaiting_confirm { border-color: var(--sf-accent); }
.sf-action-awaiting_confirm .sf-action-icon { background: var(--sf-accent); color: var(--sf-accent-text); }
.sf-action-cancelled { opacity: .6; }
.sf-action-cancelled strong { text-decoration: line-through; }
.sf-action-skipped { opacity: .6; border-style: dashed; }
.sf-action-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sf-action-args { color: var(--sf-muted); overflow-wrap: anywhere; }
.sf-action-preview { color: var(--sf-text); overflow-wrap: anywhere; }
.sf-guard { margin-left: 8px; font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 999px; vertical-align: 1px; white-space: nowrap; }
.sf-guard-strict { background: color-mix(in srgb, var(--sf-success) 12%, var(--sf-bg)); color: var(--sf-success); }
.sf-guard-no-guard { background: color-mix(in srgb, #d97706 14%, var(--sf-bg)); color: #b45309; }
.sf-btn-danger { background: var(--sf-danger); border-color: var(--sf-danger); color: #fff; }
.sf-btn:disabled { opacity: .45; cursor: not-allowed; }
.sf-danger { width: min(520px, 100%); }
.sf-danger-header { display: flex; gap: 12px; align-items: center; padding: 16px 18px; border-bottom: 1px solid var(--sf-border); }
.sf-danger-icon { flex: none; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: color-mix(in srgb, var(--sf-danger) 14%, var(--sf-bg)); color: var(--sf-danger); }
.sf-danger-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
.sf-danger-lead { margin: 0; font-weight: 600; color: var(--sf-danger); }
.sf-danger-summary { font-size: 15px; line-height: 1.5; padding: 12px 14px; border-radius: 10px; background: var(--sf-surface); border-left: 4px solid var(--sf-danger); white-space: pre-wrap; overflow-wrap: anywhere; }
.sf-danger-wait { display: flex; align-items: center; gap: 10px; }
.sf-danger-track { flex: 1; height: 6px; border-radius: 3px; background: var(--sf-surface); overflow: hidden; }
.sf-danger-fill { display: block; height: 100%; background: var(--sf-danger); transition: width 1s linear; }
.sf-danger-label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.sf-danger-label input { font: inherit; padding: 9px 12px; border-radius: 8px; border: 1px solid var(--sf-border); background: var(--sf-bg); color: var(--sf-text); outline: none; }
.sf-danger-label input:focus { border-color: var(--sf-danger); }
.sf-danger-label input:disabled { background: var(--sf-surface); cursor: not-allowed; }
.sf-danger-footer { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 18px 16px; border-top: 1px solid var(--sf-border); }
.sf-action-error { color: var(--sf-danger); }
.sf-confirm { display: flex; gap: 8px; margin-top: 6px; }
.sf-btn { font: inherit; font-size: 13px; padding: 5px 12px; border-radius: 8px; border: 1px solid var(--sf-border); background: var(--sf-bg); color: var(--sf-text); cursor: pointer; }
.sf-btn-primary { background: var(--sf-accent); border-color: var(--sf-accent); color: var(--sf-accent-text); }
.sf-spinner { width: 12px; height: 12px; border: 2px solid var(--sf-border); border-top-color: var(--sf-accent); border-radius: 50%; animation: sf-spin .7s linear infinite; }
.sf-progress { display:flex; align-items:center; gap:10px; min-height:36px; color:var(--sf-muted); font-size:13px; }
.sf-thinking-spinner { display:inline-block; color:var(--sf-accent); font-size:28px; line-height:1; animation:sf-spin 4s linear infinite; }
.sf-context-status { flex-shrink:0; border-top:1px solid var(--sf-border); padding:8px 16px; font-size:12px; color:var(--sf-muted); max-height:26dvh; overflow:auto; overflow-wrap:anywhere; }
.sf-context-status summary { cursor:pointer; color:var(--sf-text); }
.sf-context-status p { margin:6px 0; }
.sf-context-status ul { margin:6px 0; padding-left:20px; }
.sf-context-warning { color:var(--sf-text); background:color-mix(in srgb, #d97706 12%, var(--sf-bg)); border-left:3px solid #d97706; padding:6px 8px; border-radius:4px; }
.sf-usage { font-variant-numeric:tabular-nums; }
.sf-typing { display: flex; gap: 4px; align-items: center; padding: 14px 16px; }
.sf-typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--sf-muted); animation: sf-blink 1.2s infinite ease-in-out; }
.sf-typing span:nth-child(2) { animation-delay: .15s; }
.sf-typing span:nth-child(3) { animation-delay: .3s; }
.sf-composer { display: flex; gap: 8px; align-items: flex-end; padding: 12px 16px 16px; border-top: 1px solid var(--sf-border); }
.sf-composer textarea { flex: 1; resize: none; font: inherit; color: var(--sf-text); background: var(--sf-surface); border: 1px solid transparent; border-radius: 14px; padding: 10px 14px; outline: none; max-height: 160px; }
.sf-composer textarea:focus { border-color: var(--sf-accent); background: var(--sf-bg); }
.sf-send { flex: none; width: 42px; height: 42px; border-radius: 12px; border: 0; background: var(--sf-accent); color: var(--sf-accent-text); display: grid; place-items: center; cursor: pointer; }
.sf-send:disabled { opacity: .4; cursor: default; }
.sf-mic { flex: none; width: 42px; height: 42px; border-radius: 12px; border: 1px solid var(--sf-border); background: var(--sf-bg); color: var(--sf-muted); display: grid; place-items: center; cursor: pointer; transition: background .15s, color .15s, border-color .15s; }
.sf-mic:hover:not(:disabled) { color: var(--sf-text); border-color: var(--sf-muted); }
.sf-mic:disabled { opacity: .4; cursor: not-allowed; }
.sf-mic-on { background: var(--sf-danger); border-color: var(--sf-danger); color: #fff; animation: sf-pulse 1.4s ease-in-out infinite; }
.sf-mic-on:hover:not(:disabled) { color: #fff; border-color: var(--sf-danger); }
.sf-voice-error { margin: -8px 16px 12px; font-size: 12px; color: var(--sf-danger); }
@keyframes sf-pulse { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--sf-danger) 45%, transparent); } 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--sf-danger) 0%, transparent); } }
@keyframes sf-spin { to { transform: rotate(360deg); } }
@keyframes sf-blink { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
.sf-chat { min-height: 420px; max-height: 85dvh; border-radius: var(--sf-radius); border: 1px solid var(--sf-border); }
.sf-chat[data-theme="dark"] { --sf-bg:#18181b; --sf-surface:#27272a; --sf-text:#fafafa; --sf-muted:#a1a1aa; --sf-border:#3f3f46; }
@media (prefers-color-scheme: dark) { .sf-chat[data-theme="auto"] { --sf-bg:#18181b; --sf-surface:#27272a; --sf-text:#fafafa; --sf-muted:#a1a1aa; --sf-border:#3f3f46; } }
.sf-chat[data-position="bottom-right"], .sf-chat[data-position="bottom-left"] { position:fixed; bottom:16px; width:min(420px, calc(100vw - 32px)); height:min(640px, calc(100dvh - 32px)); z-index:1000; }
.sf-chat[data-position="bottom-right"] { right:16px; } .sf-chat[data-position="bottom-left"] { left:16px; }
.sf-chat button:focus-visible, .sf-chat input:focus-visible, .sf-chat textarea:focus-visible, .sf-chat select:focus-visible { outline:2px solid var(--sf-accent); outline-offset:2px; }
.sf-parameter-form { padding:16px; border-top:1px solid var(--sf-border); overflow-y:auto; max-height:55dvh; flex-shrink:1; min-height:0; }
.sf-parameter-form h3, .sf-parameter-form p { margin:0 0 8px; }
.sf-parameter-field { display:flex; flex-direction:column; gap:4px; margin:12px 0; }
.sf-parameter-field label { display:flex; justify-content:space-between; gap:12px; font-weight:600; }
.sf-parameter-field small { font-weight:400; color:var(--sf-muted); }
.sf-parameter-field input, .sf-parameter-field textarea, .sf-parameter-field select { width:100%; border:1px solid var(--sf-border); border-radius:8px; padding:8px; color:var(--sf-text); background:var(--sf-bg); font:inherit; }
.sf-parameter-field input[type="checkbox"] { width:auto; align-self:flex-start; }
.sf-parameter-field textarea { min-height:72px; resize:vertical; }
.sf-operation-result { white-space:pre-wrap; overflow-wrap:anywhere; max-height:240px; overflow:auto; font-size:12px; }
@media (prefers-reduced-motion: reduce) { .sf-chat * { animation:none !important; transition:none !important; scroll-behavior:auto !important; } }
`;

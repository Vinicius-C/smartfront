/** Copied into the application so its default assistant can be styled without a fork. */
export const WIDGET_CSS = `
.smartfront-widget {
  --smartfront-accent: #4f46e5;
  --smartfront-accent-text: #ffffff;
  --smartfront-bg: #ffffff;
  --smartfront-surface: #f5f6fa;
  --smartfront-text: #182033;
  --smartfront-muted: #667085;
  --smartfront-border: #e7eaf0;
  position: fixed; right: 24px; bottom: 24px; z-index: 1000;
  display: flex; flex-direction: column; align-items: flex-end; gap: 14px;
  width: min(420px, calc(100% - 48px)); pointer-events: none;
  font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--smartfront-text); text-align: left; color-scheme: light;
}
.smartfront-widget *, .smartfront-widget *::before { box-sizing: border-box; }
.smartfront-widget button { font-family: inherit; }
.smartfront-widget-launcher {
  pointer-events: auto; display: inline-flex; align-items: center; gap: 10px;
  min-height: 54px; padding: 8px 20px 8px 10px; border: 1px solid #ffffff26;
  border-radius: 999px; background: var(--smartfront-accent);
  color: var(--smartfront-accent-text); cursor: pointer;
  font-size: 14px; font-weight: 650; letter-spacing: -.1px;
  box-shadow: 0 6px 18px #18203324, 0 2px 4px #18203312;
  transition: transform .18s ease, box-shadow .18s ease;
}
.smartfront-widget-launcher:hover { transform: translateY(-2px); box-shadow: 0 10px 26px #18203330; }
.smartfront-widget-mark {
  display: grid; place-items: center; width: 34px; height: 34px;
  border-radius: 50%; background: #ffffff24; font-size: 23px; line-height: 1;
}
.smartfront-widget-window {
  pointer-events: auto; position: relative; display: flex; flex-direction: column;
  width: 100%; height: min(620px, calc(100dvh - 124px)); min-height: 0;
  border: 1px solid var(--smartfront-border); border-radius: 22px;
  background: var(--smartfront-bg); overflow: hidden;
  box-shadow: 0 24px 64px #18203326, 0 4px 16px #1820330d;
}
.smartfront-widget-window[hidden] { display: none !important; }
.smartfront-widget-close {
  position: absolute; top: 16px; right: 14px; z-index: 1; display: grid;
  place-items: center; width: 30px; height: 30px; padding: 0;
  border: 0; border-radius: 9px; background: transparent;
  color: var(--smartfront-muted); font-size: 24px; line-height: 1; cursor: pointer;
}
.smartfront-widget-close:hover { background: var(--smartfront-surface); color: var(--smartfront-text); }
.smartfront-widget-window > smart-chat-panel { display: block; flex: 1; min-height: 0; }
.smartfront-widget .sf-chat {
  --sf-accent: var(--smartfront-accent); --sf-accent-text: var(--smartfront-accent-text);
  --sf-bg: var(--smartfront-bg); --sf-surface: var(--smartfront-surface);
  --sf-text: var(--smartfront-text); --sf-muted: var(--smartfront-muted);
  --sf-border: var(--smartfront-border); --sf-radius: 16px;
  flex: 1; width: 100%; height: 100%; min-height: 0; max-height: none;
  border: 0; border-radius: 0; overflow: hidden; font-size: 14px;
}
.smartfront-widget .sf-header { gap: 12px; padding: 19px 52px 17px 20px; flex-shrink: 0; }
.smartfront-widget .sf-title { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; font-size: 15px; letter-spacing: -.2px; }
.smartfront-widget .sf-guard { margin: 0; padding: 0; background: transparent; font-size: 10px; letter-spacing: 0; white-space: normal; }
.smartfront-widget .sf-link { white-space: nowrap; font-size: 12px; }
.smartfront-widget .sf-messages { padding: 24px 20px; gap: 14px; }
.smartfront-widget .sf-empty { width: 100%; max-width: 290px; padding: 12px 0; }
.smartfront-widget .sf-empty::before {
  content: '✦'; display: grid; place-items: center; width: 56px; height: 56px;
  margin: 0 auto 20px; border-radius: 18px; font-size: 32px; color: var(--sf-accent);
  background: color-mix(in srgb, var(--sf-accent) 9%, var(--sf-bg));
}
.smartfront-widget .sf-empty p { margin-bottom: 22px; font-size: 24px; font-weight: 650; line-height: 1.3; letter-spacing: -.7px; }
.smartfront-widget .sf-chip { border-radius: 12px; padding: 10px 16px; font-size: 13px; }
.smartfront-widget .sf-bubble { line-height: 1.65; }
.smartfront-widget .sf-composer { padding: 14px 16px 12px; gap: 10px; }
.smartfront-widget .sf-composer textarea { min-width: 0; min-height: 44px; padding: 11px 13px; font-size: 14px; line-height: 1.5; }
.smartfront-widget .sf-send { width: 44px; height: 44px; border-radius: 13px; }
.smartfront-widget-hint { flex: none; margin: 0; padding: 0 16px 12px; font-size: 10px; text-align: center; color: var(--smartfront-muted); background: var(--smartfront-bg); }
.smartfront-widget button:focus-visible, .smartfront-widget textarea:focus-visible { outline: 3px solid var(--smartfront-accent); outline-offset: 3px; }
.smartfront-widget[data-theme="dark"] { --smartfront-bg:#171c2a; --smartfront-surface:#222939; --smartfront-text:#f2f4f8; --smartfront-muted:#a3adc0; --smartfront-border:#313a4d; color-scheme:dark; }
@media (prefers-color-scheme: dark) {
  .smartfront-widget[data-theme="auto"] { --smartfront-bg:#171c2a; --smartfront-surface:#222939; --smartfront-text:#f2f4f8; --smartfront-muted:#a3adc0; --smartfront-border:#313a4d; color-scheme:dark; }
}
@media (max-width: 480px) {
  .smartfront-widget { right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); width: calc(100% - 24px); gap: 10px; }
  .smartfront-widget-window { height: min(620px, calc(100dvh - 100px)); border-radius: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .smartfront-widget-launcher { transition: none; }
  .smartfront-widget-launcher:hover { transform: none; }
}
`;

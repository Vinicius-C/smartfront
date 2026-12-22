# @smartfront/ui

Style Smartfront chat panels and build custom dialogs and diagnostic views. The React, Vue and Angular adapters inject the shared CSS when they mount in the browser.

## Load styles before the panel mounts

For server-rendered apps or an explicit CSS bundle, install the package and import its stylesheet at the app entry point.

```sh
npm install @smartfront/ui
```

```ts
import '@smartfront/ui/styles.css';
```

## Match your app's colors

Override the design tokens on the chat panel in your own stylesheet.

```css
.sf-chat {
  --sf-accent: #155e75;
  --sf-surface: #f0f9ff;
  --sf-radius: 12px;
}
```

You can also set `--sf-bg`, `--sf-text`, `--sf-muted` and `--sf-border`. The adapters support light, dark and automatic themes.

## Custom interfaces

| Export | Purpose |
| --- | --- |
| `injectStyles()` | Insert the shared stylesheet once in the browser. |
| `focusModal()`, `trapModalFocus()` | Move focus into a dialog, keep Tab inside and restore focus on close. |
| `buildDebugRound()`, `formatDebugValue()` | Format diagnostics from the server for a custom inspector. |

Connect the panel to [@smartfront/server](https://www.npmjs.com/package/@smartfront/server) for model-backed chat. Keep diagnostics off in production because they can contain prompts and application data.

[React](https://www.npmjs.com/package/@smartfront/react) · [Vue](https://www.npmjs.com/package/@smartfront/vue) · [Angular](https://www.npmjs.com/package/@smartfront/angular)

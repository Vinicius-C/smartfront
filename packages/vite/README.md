# @smartfront/vite

Extract Smartfront operation descriptions and parameter schemas from JSDoc comments during a Vite build. Use this optional plugin if you prefer to keep metadata next to an operation registration. Explicit module definitions work without it.

## Install

```sh
npm install -D @smartfront/vite
```

The plugin runs at build time. For chat, connect a framework adapter to a backend such as [@smartfront/server](https://www.npmjs.com/package/@smartfront/server). Keep model credentials on that server.

## Configure Vite

Place `smartfront()` before the framework plugin in `vite.config.ts`. This example uses React.

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { smartfront } from '@smartfront/vite';

export default defineConfig({
  plugins: [smartfront(), react()],
});
```

## Register a page operation

Mount this component inside a [SmartfrontProvider](https://www.npmjs.com/package/@smartfront/react). Ask **“Switch to dark mode”** to try it.

```tsx
import { useSmartOperation } from '@smartfront/react';

export function ThemeOperation() {
  /**
   * @operation setTheme
   * @description Change the page color scheme
   * @param {"light"|"dark"} theme
   * @example Switch to dark mode
   */
  useSmartOperation('setTheme', ({ theme }: { theme: string }) => {
    document.documentElement.style.colorScheme = theme;
  });

  return null;
}
```

The comment must immediately precede the call and match its literal operation name. The plugin supports Vue `<script setup>` and generates source maps. Explicit options override extracted metadata. For computed names or aliased registrations, pass metadata explicitly.

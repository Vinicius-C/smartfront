import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  noExternal: ['@smartfront/server', '@smartfront/core', 'zod'],
  external: ['express', 'cors'],
});

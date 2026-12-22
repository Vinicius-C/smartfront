import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
export default defineConfig({
  resolve: { alias: Object.fromEntries(['core', 'react', 'vue', 'server', 'vite', 'ui'].map((name) => [`@smartfront/${name}`, resolve(`packages/${name}/src/index.${name === 'react' ? 'tsx' : 'ts'}`)])) },
  test: { include: ['tests/**/*.{test,spec}.{ts,tsx}'], environment: 'node', restoreMocks: true,
    coverage: { provider: 'v8', include: ['packages/{core,server,vite}/src/**/*.ts'],
      exclude: ['packages/core/src/index.ts', 'packages/server/src/source.ts', 'packages/server/src/validate.ts', '**/*.d.ts'],
      reporter: ['text', 'json', 'json-summary'], reportOnFailure: true },
  },
});

import { defineConfig } from 'tsup';
export default defineConfig({ entry: ['src/index.tsx'], format: ['esm'], dts: true, clean: true, sourcemap: true, target: 'es2022', external: ['react', 'react/jsx-runtime', 'vue', 'vite', '@smartfront/core', '@smartfront/ui'] });

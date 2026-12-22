import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Forward chat requests to the demo backend (demo/server) so no CORS setup is needed in dev.
    proxy: { '/v1': 'http://127.0.0.1:8787' },
  },
});

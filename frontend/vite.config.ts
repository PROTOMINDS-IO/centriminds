// Vite (dev server, build) and Vitest. In development /api goes to the server
// on port 3000 (`make up`, or `python -m app serve` in backend/), or to
// API_PROXY_TARGET (`make dev` runs Vite in a container next to it). Built,
// the app is served by that server itself (backend/app/web.py).
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { licences } from './licences.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), licences()],
  build: {
    // three.js and react-three-fiber make one ~900 kB chunk (240 kB gzip)
    // that cannot be split further; it is loaded only with the workspace
    // and the sign-in backdrop. Warn about anything else that grows past it.
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    // The page tests drive whole pages through several steps; on a busy
    // machine or CI runner one can take longer than the 5 s default.
    testTimeout: 15_000,
  },
});

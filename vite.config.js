import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // services pick the mock or the real server at startup with top-level await
  build: { target: 'esnext' },
  // `npm run dev`: the Vite dev server forwards the game socket to the local Node server
  server: {
    host: true, // Exposes the server to your network
    proxy: {
      '/ws': {
        target: 'ws://127.0.0.1:3001', // Fixes Node IPv6 localhost resolution issues
        ws: true,
      },
    },
  },
});
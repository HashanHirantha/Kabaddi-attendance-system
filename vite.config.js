import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    watch: { usePolling: process.env.VITE_POLLING === 'true' },
    proxy: {
      '/api/broadcast': {
        target: process.env.BOT_SERVICE_URL || 'http://bot:4000',
        changeOrigin: true,
      },
    },
  },
  preview: { host: true, port: 4173 },
  build: { chunkSizeWarningLimit: 1600 },
});

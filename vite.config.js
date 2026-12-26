import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // Needed for hot-reload when the project folder is mounted into Docker on Windows
    watch: { usePolling: process.env.VITE_POLLING === 'true' },
  },
  preview: { host: true, port: 4173 },
  build: { chunkSizeWarningLimit: 1600 },
});

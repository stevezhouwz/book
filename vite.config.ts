import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// @ts-ignore process is provided by Node at config time
const host: string | undefined = process.env.TAURI_DEV_HOST;

export default defineConfig({
  base: './',
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});

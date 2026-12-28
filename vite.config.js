import { defineConfig } from 'vite';

// Relative base so the same build works on GitHub Pages (/repo/), Capacitor (https://localhost) and file previews.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    assetsInlineLimit: 4096,
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
});

import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  css: { postcss: { plugins: [] } },
  server: { host: '127.0.0.1' },
  build: {
    outDir: 'dist/simulation-review',
    rollupOptions: { input: resolve('simulation-review.html') },
  },
});

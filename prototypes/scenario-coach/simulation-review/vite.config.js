import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { simulationAdvisorPlugin } from './live-advisor-server.mjs';

export default defineConfig({
  css: { postcss: { plugins: [] } },
  plugins: [simulationAdvisorPlugin()],
  server: { host: '127.0.0.1' },
  build: {
    outDir: 'dist/simulation-review',
    rollupOptions: { input: resolve('simulation-review.html') },
  },
});

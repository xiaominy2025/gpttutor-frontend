import { defineConfig } from 'vite';
import { advisorLocalPlugin } from './advisor-server.mjs';

export default defineConfig({
  css: { postcss: { plugins: [] } },
  plugins: [advisorLocalPlugin()],
  server: { host: '127.0.0.1' },
});

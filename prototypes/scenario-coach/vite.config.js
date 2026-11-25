import { defineConfig } from 'vite';
import { advisorLocalPlugin } from './advisor-server.mjs';

export default defineConfig(({ mode }) => ({
  css: { postcss: { plugins: [] } },
  plugins: [advisorLocalPlugin(), {
    name: 'scenario-alpha-release-title',
    transformIndexHtml(html) {
      if (!['scenario-alpha-live', 'scenario-production'].includes(mode)) return html;
      return html.replace('Scenario Analysis Coach V0.9 |', 'Scenario Analysis Coach V0.93 |');
    },
  }],
  server: { host: '127.0.0.1' },
}));

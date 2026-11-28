import { defineConfig } from 'vite';
import { advisorPreview } from './advisor-preview.js';
export default defineConfig({ base: './', css: { postcss: { plugins: [] } }, plugins: [advisorPreview()] });

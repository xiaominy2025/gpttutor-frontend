import { defineConfig } from 'vite';
import { advisorPreview } from './advisor-preview.js';
export default defineConfig(({ mode }) => ({ base: './', css: { postcss: { plugins: [] } }, plugins: mode === 'alpha' ? [] : [advisorPreview()] }));

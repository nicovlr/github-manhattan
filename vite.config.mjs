import { defineConfig } from 'vite';
import { handle } from './server/contributions.mjs';
const api = { name: 'api', configureServer(s) { s.middlewares.use(handle); }, configurePreviewServer(s) { s.middlewares.use(handle); } };
export default defineConfig({ base: './', plugins: [api], build: { chunkSizeWarningLimit: 900 } });

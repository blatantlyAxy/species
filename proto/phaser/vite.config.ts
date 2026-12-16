import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// The side app reads Mayfly's own rules, art and sound from ../../src, so the dev server may serve files from the repo root.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { fs: { allow: [repoRoot] } },
  build: { chunkSizeWarningLimit: 2500 },
});

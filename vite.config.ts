import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = fileURLToPath(new URL('.', import.meta.url));

/**
 * `@/` points at src/shared — vendored copies of the contract modules
 * (registry, schema builder, generated PocketBase types) whose source of
 * truth is irshad-frontend. Those modules import each other as `@/...`, so
 * the alias keeps that prefix and they resolve verbatim, no rewriting.
 * This app's own code lives behind `~/`.
 *
 * `npm run sync-shared` refreshes the copies from ../irshad-frontend;
 * `npm run sync-shared:check` fails on drift. See the README.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^~\//, replacement: `${here}src/` },
      { find: /^@\//, replacement: `${here}src/shared/` },
    ],
  },
  server: {
    port: 5174,
  },
});

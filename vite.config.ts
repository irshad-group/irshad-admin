import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = fileURLToPath(new URL('.', import.meta.url));

/**
 * `@/` points into the Next.js app next door, not into this project.
 *
 * The registry, the Zod schema builder and the generated PocketBase types are
 * the contract between the two apps; copying them would guarantee they drift.
 * Those modules import each other as `@/...`, so the alias has to use the same
 * prefix they do — this app's own code lives behind `~/`.
 *
 * The trade-off is a hard requirement that irshad-frontend sits beside this
 * directory. See the README.
 */
const SHARED_SRC = fileURLToPath(new URL('../irshad-frontend/src', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^~\//, replacement: `${here}src/` },
      { find: /^@\//, replacement: `${SHARED_SRC}/` },
    ],
    /*
     * The shared `schema.ts` imports zod as a bare specifier. Resolved from
     * where that file sits, it would come out of irshad-frontend's
     * node_modules; deduping pins it to this app's copy so the version this
     * package.json declares is the version that ships.
     */
    dedupe: ['zod', 'react', 'react-dom'],
  },
  server: {
    port: 5174,
    fs: {
      // Dev-server reads reach outside the project root to load the shared modules.
      allow: [here, SHARED_SRC],
    },
  },
});

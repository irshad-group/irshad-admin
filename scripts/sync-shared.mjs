#!/usr/bin/env node
/**
 * Copies the shared contract modules from ../irshad-frontend into src/shared/
 * so this repo builds standalone (Railway only sees this repo).
 *
 * irshad-frontend remains the source of truth — edit there, then run
 * `npm run sync-shared`. `--check` diffs instead of copying (non-zero exit on
 * drift), for CI or a quick sanity check.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FRONTEND_SRC = join(here, '..', '..', 'irshad-frontend', 'src');
const SHARED_DEST = join(here, '..', 'src', 'shared');

// Paths relative to each src/ root. Files are copied verbatim; their internal
// `@/...` imports keep working because the alias points at src/shared.
const FILES = [
  'lib/admin/registry.ts',
  'lib/admin/schema.ts',
  'types/pb.ts',
  'components/public/home/icons.tsx',
  'components/ui/primitives.tsx',
];

const check = process.argv.includes('--check');

if (!existsSync(FRONTEND_SRC)) {
  console.error(`sync-shared: ${FRONTEND_SRC} not found.`);
  console.error('irshad-frontend must sit beside this repo to sync. The committed copies in src/shared/ are still used for builds.');
  process.exit(1);
}

let drifted = 0;
for (const rel of FILES) {
  const from = join(FRONTEND_SRC, rel);
  const to = join(SHARED_DEST, rel);
  if (!existsSync(from)) {
    console.error(`sync-shared: missing in frontend: ${rel}`);
    process.exit(1);
  }
  if (check) {
    const same = existsSync(to) && readFileSync(from, 'utf8') === readFileSync(to, 'utf8');
    if (!same) {
      console.error(`drift: ${rel}`);
      drifted++;
    }
  } else {
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    console.log(`synced: ${rel}`);
  }
}

if (check) {
  if (drifted) {
    console.error(`\n${drifted} file(s) differ from irshad-frontend. Run \`npm run sync-shared\`.`);
    process.exit(1);
  }
  console.log('src/shared is in sync with irshad-frontend.');
}

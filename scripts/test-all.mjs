#!/usr/bin/env node
/**
 * Runs package unit tests.
 * Vitest on Windows mapped drives (Q:) can fail with ERR_UNSUPPORTED_ESM_URL_SCHEME.
 * Prefer a local NTFS checkout when available; otherwise run in-place.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localMirror = 'C:\\Users\\User\\Projects\\universal-qe';
const root =
  existsSync(path.join(localMirror, 'package.json')) && /^[A-Z]:\\$/i.test(path.parse(here).root)
    ? localMirror
    : here;

if (root !== here) {
  process.stdout.write(`Using local test root: ${root}\n`);
  process.stdout.write('(Vitest is unreliable on mapped NAS drive letters.)\n');
}

const packages = [
  'packages/shared',
  'packages/contracts',
  'packages/configuration',
  'packages/plugin-system',
  'packages/engine-registry',
  'packages/core',
  'packages/security',
  'packages/ai-gateway',
  'packages/integrations',
  'engines/web-playwright',
  'engines/api',
  'engines/database',
];

let failed = 0;

for (const rel of packages) {
  const dir = path.join(root, rel);
  if (!existsSync(path.join(dir, 'package.json'))) continue;
  process.stdout.write(`\n▶ test ${rel}\n`);
  const result = spawnSync('npx', ['vitest', 'run'], {
    cwd: dir,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) failed += 1;
}

process.stdout.write(`\n▶ test project tests/\n`);
{
  const result = spawnSync('node', [path.join(root, 'scripts', 'test-project.mjs')], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) failed += 1;
}

if (failed > 0) {
  process.stdout.write(`\n${failed} test suite(s) failed.\n`);
  process.exit(1);
}
process.stdout.write('\nAll tests passed.\n');

#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localMirror = 'C:\\Users\\User\\Projects\\universal-qe';
const root =
  existsSync(path.join(localMirror, 'package.json')) && /^[A-Z]:\\$/i.test(path.parse(process.cwd()).root)
    ? localMirror
    : here;

if (!existsSync(path.join(root, '.uqe', 'config.yaml'))) {
  process.stdout.write('Creating default project config for tests...\n');
  spawnSync(
    'node',
    [
      'apps/cli/dist/index.js',
      'init',
      '--name',
      'Demo',
      '--app',
      'Demo',
      '--url',
      'https://example.com',
      '--api-url',
      'https://httpbin.org',
      '--yes',
      '--force',
    ],
    { cwd: root, stdio: 'inherit', shell: true },
  );
}

process.stdout.write(`Running project tests in ${root}\n`);
const result = spawnSync(
  'npx',
  [
    'vitest',
    'run',
    'tests/web/smoke.test.ts',
    'tests/api/get.test.ts',
    'tests/api/post-json.test.ts',
    'tests/db/smoke.test.ts',
    '--root',
    root,
  ],
  { cwd: root, stdio: 'inherit', shell: true },
);

process.exit(result.status ?? 1);

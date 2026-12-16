#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const buildOrder = [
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
  'apps/cli',
];

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

for (const rel of buildOrder) {
  const tsconfig = path.join(root, rel, 'tsconfig.json');
  if (!existsSync(tsconfig)) {
    continue;
  }
  process.stdout.write(`\n▶ build ${rel}\n`);
  run('npx', ['tsc', '-p', tsconfig]);
  // Refresh copies after each package so dependents resolve @uqe/* without symlinks
  run('node', [path.join('scripts', 'link-workspace.mjs')]);
}

process.stdout.write('\nBuild complete.\n');

#!/usr/bin/env node
/**
 * UNC-safe CLI launcher. Resolves repo root from this file.
 * Active app project lives under projects/<slug> (see .uqe/active-project).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'apps', 'cli', 'dist', 'index.js');

if (!existsSync(cli)) {
  process.stderr.write(
    `CLI not built: ${cli}\nRun: node "${path.join(root, 'scripts', 'build-all.mjs')}"\n`,
  );
  process.exit(1);
}

let cwd = root;
try {
  const active = readFileSync(path.join(root, '.uqe', 'active-project'), 'utf8').trim();
  if (active) {
    const projectDir = path.join(root, 'projects', active);
    if (existsSync(projectDir)) cwd = root; // CLI resolves project itself; keep repo cwd
  }
} catch {
  // ignore
}

const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
  shell: false,
});

process.exit(result.status ?? 1);

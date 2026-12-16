#!/usr/bin/env node
/**
 * One-command setup that works on local disks and NAS/SMB shares.
 * Prefer npm (more reliable on network volumes than pnpm symlinks).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(command, args) {
  process.stdout.write(`\n$ ${command} ${args.join(' ')}\n`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      // Avoid pnpm CoW/symlink failures on SMB
      npm_config_install_links: 'false',
    },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

process.stdout.write('Universal QE setup\n');
run('npm', ['install', '--install-links=false', '--no-fund', '--no-audit']);
run('node', [path.join('scripts', 'build-all.mjs')]);
run('npx', ['playwright', 'install', 'chromium']);
process.stdout.write(
  '\nSetup complete. Next:\n  npm run uqe -- project list\n  npm run uqe -- run nl tests/nl/home-smoke.md\n  npm run dashboard\n',
);

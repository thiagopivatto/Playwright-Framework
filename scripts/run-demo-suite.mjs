#!/usr/bin/env node
/**
 * Demo suite — Playwright TypeScript specs across sample projects.
 * Default: headed Chromium (set UQE_HEADLESS=1 for CI/headless).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const headless = process.env.UQE_HEADLESS === '1' || process.argv.includes('--headless');
const projectFilter = process.argv.find((a) => a.startsWith('--project='))?.slice('--project='.length);

const args = ['playwright', 'test'];
if (!headless) args.push('--headed');
if (projectFilter) args.push(`--project=${projectFilter}`);

process.stdout.write('Universal QE — Playwright demo suite\n');
process.stdout.write(`Mode: ${headless ? 'headless' : 'headed (visible browser)'}\n`);
process.stdout.write(`Root: ${root}\n`);
if (projectFilter) process.stdout.write(`Project filter: ${projectFilter}\n`);
process.stdout.write(`Command: npx ${args.join(' ')}\n\n`);

const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  args,
  {
    cwd: root,
    env: {
      ...process.env,
      UQE_HEADED: headless ? '0' : '1',
    },
    stdio: 'inherit',
    shell: true,
  },
);

process.exit(result.status ?? 1);

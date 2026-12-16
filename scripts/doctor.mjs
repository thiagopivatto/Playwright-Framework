#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';

const require = createRequire(import.meta.url);

function section(title) {
  console.log(`\n== ${title} ==`);
}

function check(name, ok, detail = '') {
  const mark = ok ? 'OK' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
}

function tryCmd(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

let failures = 0;

section('Runtime');
const nodeVersion = process.versions.node;
const major = Number(nodeVersion.split('.')[0]);
if (!check('Node.js >= 20', major >= 20, `found ${nodeVersion}`)) failures += 1;

const npmVersion = tryCmd('npm -v');
if (!check('npm available', Boolean(npmVersion), npmVersion ?? 'not found')) failures += 1;
const pnpmVersion = tryCmd('pnpm -v');
check('pnpm available (optional)', Boolean(pnpmVersion), pnpmVersion ?? 'not required on NAS');

section('Workspace');
if (!check('package.json present', existsSync('package.json'))) failures += 1;
const packages = [
  'packages/shared/package.json',
  'packages/contracts/package.json',
  'packages/configuration/package.json',
  'packages/plugin-system/package.json',
  'packages/engine-registry/package.json',
  'packages/core/package.json',
  'engines/web-playwright/package.json',
  'engines/api/package.json',
  'engines/database/package.json',
  'apps/cli/package.json',
  'apps/dashboard/server.mjs',
];
for (const pkg of packages) {
  if (!check(`package ${pkg}`, existsSync(pkg))) failures += 1;
}

section('Architecture docs');
for (const doc of ['docs/ARCHITECTURE.md', 'docs/ROADMAP.md', 'README.md', 'deploy/Dockerfile']) {
  if (!check(doc, existsSync(doc))) failures += 1;
}
check('config/tsconfig.base.json', existsSync('config/tsconfig.base.json'));
check('apps/api/server.mjs', existsSync('apps/api/server.mjs'));
check('packages/security/package.json', existsSync('packages/security/package.json'));
check('packages/ai-gateway/package.json', existsSync('packages/ai-gateway/package.json'));
check('packages/integrations/package.json', existsSync('packages/integrations/package.json'));

section('Optional tooling');
const dockerVersion = tryCmd('docker -v');
if (dockerVersion) {
  check('Docker', true, dockerVersion);
} else {
  console.log('[SKIP] Docker — not installed (optional; see deploy/)');
}
const gitVersion = tryCmd('git --version');
check('git', Boolean(gitVersion), gitVersion ?? 'missing');

if (existsSync('node_modules')) {
  section('Installed packages');
  try {
    require.resolve('typescript/package.json');
    check('typescript resolvable', true);
  } catch {
    check('typescript resolvable', false, 'run npm run setup');
    failures += 1;
  }
  check('@uqe/shared linked', existsSync('node_modules/@uqe/shared'), 'run npm run build');
  check('@uqe/security linked', existsSync('node_modules/@uqe/security'), 'run npm run build');
  check('@uqe/ai-gateway linked', existsSync('node_modules/@uqe/ai-gateway'), 'run npm run build');
  check('@uqe/integrations linked', existsSync('node_modules/@uqe/integrations'), 'run npm run build');
  check('@uqe/engine-database linked', existsSync('node_modules/@uqe/engine-database'), 'run npm run build');
  check('@uqe/cli linked', existsSync('node_modules/@uqe/cli'), 'run npm run build');
} else {
  section('Installed packages');
  check('node_modules', false, 'run npm run setup');
  failures += 1;
}

section('Summary');
if (failures > 0) {
  console.log(`Doctor found ${failures} blocking issue(s).`);
  process.exit(1);
}
console.log('Doctor passed foundational checks.');
process.exit(0);

#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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
    return execSync(cmd, { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

let failures = 0;

section('Runtime');
const nodeVersion = process.versions.node;
const major = Number(nodeVersion.split('.')[0]);
if (!check('Node.js >= 20', major >= 20, `found ${nodeVersion}`)) failures += 1;

const pnpmVersion = tryCmd('pnpm -v');
if (!check('pnpm available', Boolean(pnpmVersion), pnpmVersion ?? 'not found')) failures += 1;

section('Workspace');
const rootPkg = existsSync('package.json');
if (!check('package.json present', rootPkg)) failures += 1;

const workspace = existsSync('pnpm-workspace.yaml');
if (!check('pnpm-workspace.yaml present', workspace)) failures += 1;

const packages = [
  'packages/shared/package.json',
  'packages/contracts/package.json',
  'packages/configuration/package.json',
  'packages/plugin-system/package.json',
  'packages/engine-registry/package.json',
  'packages/core/package.json',
];
for (const pkg of packages) {
  if (!check(`package ${pkg}`, existsSync(pkg))) failures += 1;
}

section('Architecture docs');
for (const doc of ['ARCHITECTURE.md', 'ROADMAP.md', 'IMPLEMENTATION_STATUS.md']) {
  if (!check(doc, existsSync(doc))) failures += 1;
}

section('Optional tooling');
const dockerVersion = tryCmd('docker -v');
check('Docker', Boolean(dockerVersion), dockerVersion ?? 'not installed (Compose validation deferred)');
const gitVersion = tryCmd('git --version');
check('git', Boolean(gitVersion), gitVersion ?? 'missing');

if (existsSync('node_modules')) {
  section('Installed packages');
  try {
    require.resolve('typescript/package.json');
    check('typescript resolvable', true);
  } catch {
    check('typescript resolvable', false, 'run pnpm install');
    failures += 1;
  }
} else {
  section('Installed packages');
  check('node_modules', false, 'run pnpm install');
  failures += 1;
}

section('Summary');
if (failures > 0) {
  console.log(`Doctor found ${failures} blocking issue(s).`);
  process.exit(1);
}
console.log('Doctor passed foundational checks.');
process.exit(0);

#!/usr/bin/env node
/**
 * Copy workspace packages into node_modules/@uqe/* (no symlinks).
 * Required on NAS/SMB volumes where pnpm/npm workspace links fail.
 */
import { cpSync, existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targetRoot = path.join(root, 'node_modules', '@uqe');

const packages = [
  ['packages/shared', 'shared'],
  ['packages/contracts', 'contracts'],
  ['packages/configuration', 'configuration'],
  ['packages/plugin-system', 'plugin-system'],
  ['packages/engine-registry', 'engine-registry'],
  ['packages/core', 'core'],
  ['packages/security', 'security'],
  ['packages/ai-gateway', 'ai-gateway'],
  ['packages/integrations', 'integrations'],
  ['engines/web-playwright', 'engine-web-playwright'],
  ['engines/api', 'engine-api'],
  ['engines/database', 'engine-database'],
  ['apps/cli', 'cli'],
];

mkdirSync(targetRoot, { recursive: true });

for (const [rel, name] of packages) {
  const source = path.join(root, rel);
  const pkgJsonPath = path.join(source, 'package.json');
  if (!existsSync(pkgJsonPath)) {
    continue;
  }

  const dest = path.join(targetRoot, name);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });

  cpSync(pkgJsonPath, path.join(dest, 'package.json'));
  const dist = path.join(source, 'dist');
  if (existsSync(dist)) {
    cpSync(dist, path.join(dest, 'dist'), { recursive: true });
  }
  const plugin = path.join(source, 'uqe.plugin.json');
  if (existsSync(plugin)) {
    cpSync(plugin, path.join(dest, 'uqe.plugin.json'));
  }

  // Rewrite workspace:* deps to local @uqe names so Node can resolve from node_modules
  const pkg = JSON.parse(readFileSync(path.join(dest, 'package.json'), 'utf8'));
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
    if (!pkg[section]) continue;
    for (const [dep, version] of Object.entries(pkg[section])) {
      if (typeof version === 'string' && version.startsWith('workspace:')) {
        pkg[section][dep] = '*';
      }
    }
  }
  writeFileSync(path.join(dest, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  process.stdout.write(`linked @uqe/${name}\n`);
}

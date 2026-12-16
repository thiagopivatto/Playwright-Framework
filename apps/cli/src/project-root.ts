import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { resolveProjectRoot } from '@uqe/configuration';

/** Monorepo root (contains package.json + projects/). */
export function repoRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(dir, 'package.json')) && existsSync(path.join(dir, 'scripts'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

/** Active app folder under projects/<slug> (or legacy repo root). */
export async function activeProjectRoot(): Promise<string> {
  return resolveProjectRoot(repoRoot());
}

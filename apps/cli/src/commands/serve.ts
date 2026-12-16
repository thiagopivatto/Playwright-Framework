import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { printErr, println } from '../io.js';

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(path.join(dir, 'apps', 'dashboard', 'server.mjs'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

/** Unified control plane: dashboard UI + API on one process (default :4173). */
export async function cmdServe(_argv: string[]): Promise<number> {
  const root = findRepoRoot();
  const server = path.join(root, 'apps', 'dashboard', 'server.mjs');
  if (!existsSync(server)) {
    printErr(`Dashboard server not found at ${server}`);
    return 1;
  }

  const port = process.env.UQE_DASHBOARD_PORT ?? process.env.UQE_API_PORT ?? '4173';
  println('Starting Universal QE (unified UI + API)…');
  println(`URL: http://127.0.0.1:${port}`);
  println('Legacy API-only: npm run serve:api');
  println('');

  return await new Promise((resolve) => {
    const child = spawn(process.execPath, [server], {
      cwd: root,
      env: { ...process.env, UQE_DASHBOARD_PORT: port },
      stdio: 'inherit',
    });
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

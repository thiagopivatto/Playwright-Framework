import { spawn } from 'node:child_process';
import path from 'node:path';
import {
  getActiveBaseUrl,
  loadProjectConfig,
  projectConfigExists,
} from '@uqe/configuration';
import { getFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

/**
 * Launches Playwright codegen; user saves TS, optionally convert hints printed for NL.
 */
export async function cmdRecord(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  if (!(await projectConfigExists(projectRoot))) {
    printErr('No project found.');
    return 1;
  }
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }
  const url =
    getFlag(argv, 'url') ??
    getActiveBaseUrl(loaded.value.config) ??
    'https://example.com/';
  const out =
    getFlag(argv, 'out') ??
    path.join(projectRoot, 'tests', 'web', `recorded-${Date.now()}.ts`);

  println('Starting Playwright codegen…');
  println(`URL: ${url}`);
  println(`Output: ${out}`);
  println('');
  println('After recording, optional NL sketch:');
  println('  1. Open /');
  println('  2. Click "…"');
  println('  3. Expect text "…"');

  return await new Promise((resolve) => {
    const child = spawn(
      process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['playwright', 'codegen', url, '-o', out],
      { cwd: projectRoot, stdio: 'inherit', shell: true },
    );
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

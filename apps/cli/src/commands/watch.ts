import { watch } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { println, printErr } from '../io.js';
import { activeProjectRoot, repoRoot } from '../project-root.js';

export async function cmdWatch(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const root = repoRoot();
  const target = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'nl';
  const watchDir =
    target === 'nl'
      ? path.join(projectRoot, 'tests', 'nl')
      : path.join(projectRoot, 'tests');

  println(`Watching ${path.relative(root, watchDir)} — re-run on save (Ctrl+C to stop)`);

  let running = false;
  let pending = false;

  const run = () => {
    if (running) {
      pending = true;
      return;
    }
    running = true;
    const args =
      target === 'nl'
        ? ['run', 'nl']
        : target === 'all'
          ? ['run', 'all']
          : ['run', target];
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'uqe.mjs'), ...args], {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
    });
    child.on('close', () => {
      running = false;
      if (pending) {
        pending = false;
        run();
      }
    });
    child.on('error', (err) => {
      running = false;
      printErr(String(err));
    });
  };

  let timer: NodeJS.Timeout | undefined;
  try {
    watch(watchDir, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      if (!/\.(md|ts|js)$/i.test(filename)) return;
      println(`\nChanged: ${filename}`);
      clearTimeout(timer);
      timer = setTimeout(run, 300);
    });
  } catch (cause) {
    printErr(`Cannot watch ${watchDir}: ${cause instanceof Error ? cause.message : String(cause)}`);
    return 1;
  }

  run();
  await new Promise(() => {
    // keep process alive until Ctrl+C
  });
  return 0;
}

import { spawn } from 'node:child_process';
import path from 'node:path';
import { listProjectSlugs } from '@uqe/configuration';
import { getFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { repoRoot } from '../project-root.js';

async function runProject(
  root: string,
  slug: string,
  args: string[],
): Promise<{ slug: string; code: number }> {
  return await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [path.join(root, 'scripts', 'uqe.mjs'), ...args],
      {
        cwd: root,
        env: { ...process.env, UQE_PROJECT: slug },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let out = '';
    child.stdout?.on('data', (d) => {
      out += d.toString();
    });
    child.stderr?.on('data', (d) => {
      out += d.toString();
    });
    child.on('close', (code) => {
      println(`── ${slug} → exit ${code ?? 1}`);
      if (out.trim()) println(out.trim());
      resolve({ slug, code: code ?? 1 });
    });
  });
}

/** Run a command across projects/* with a worker limit. */
export async function cmdWorkspace(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'run';
  if (sub !== 'run') {
    printErr('Usage: uqe workspace run [--workers N] [--tag smoke] -- <run args>');
    printErr('Example: uqe workspace run --workers 2 -- run nl');
    return 2;
  }

  const root = repoRoot();
  const workers = Math.max(1, Number(getFlag(argv, 'workers') ?? '2') || 2);
  const dash = argv.indexOf('--');
  const runArgs = dash >= 0 ? argv.slice(dash + 1) : ['run', 'nl'];
  const slugs = await listProjectSlugs(root);
  const filtered = slugs.filter((s) => s !== '_shared');

  if (filtered.length === 0) {
    println('No projects under projects/');
    return 0;
  }

  println(`Workspace run: ${filtered.length} project(s), workers=${workers}`);
  println(`Args: ${runArgs.join(' ')}`);
  println('');

  const queue = [...filtered];
  const results: Array<{ slug: string; code: number }> = [];

  async function worker() {
    while (queue.length > 0) {
      const slug = queue.shift();
      if (!slug) break;
      // set active project via file for child reliability
      const { setActiveProjectSlug } = await import('@uqe/configuration');
      await setActiveProjectSlug(root, slug);
      results.push(await runProject(root, slug, runArgs));
    }
  }

  await Promise.all(Array.from({ length: Math.min(workers, filtered.length) }, () => worker()));
  const failed = results.filter((r) => r.code !== 0);
  println('');
  println(`Done: ${results.length - failed.length} ok / ${failed.length} failed`);
  return failed.length === 0 ? 0 : 1;
}

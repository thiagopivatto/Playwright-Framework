import { spawn } from 'node:child_process';
import path from 'node:path';
import {
  enqueueJob,
  loadQueue,
  nextPending,
  updateJob,
} from '@uqe/core';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { repoRoot } from '../project-root.js';

export async function cmdQueue(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'list';
  const root = repoRoot();

  if (sub === 'list') {
    const state = await loadQueue(root);
    if (state.jobs.length === 0) {
      println('Queue empty');
      return 0;
    }
    for (const job of state.jobs.slice(-20)) {
      println(
        `${job.id.slice(0, 8)}  ${job.status.padEnd(8)}  ${job.command.join(' ')}${job.projectSlug ? `  [${job.projectSlug}]` : ''}`,
      );
    }
    return 0;
  }

  if (sub === 'add') {
    const cmd = argv.slice(1).filter((a) => a !== '--');
    if (cmd.length === 0) {
      printErr('Usage: uqe queue add run nl | uqe queue add run all --project slug');
      return 2;
    }
    const projectSlug = getFlag(argv, 'project');
    const job = await enqueueJob(root, cmd, projectSlug);
    println(`Enqueued ${job.id}`);
    return 0;
  }

  if (sub === 'worker' || sub === 'drain') {
    const once = hasFlag(argv, 'once') || sub === 'drain';
    println(`Queue worker ${once ? '(drain once)' : '(loop)'}…`);
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const state = await loadQueue(root);
      const job = nextPending(state);
      if (!job) {
        if (once) {
          println('Queue drained');
          return 0;
        }
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      await updateJob(root, job.id, {
        status: 'running',
        startedAt: new Date().toISOString(),
      });
      println(`Running ${job.id}: ${job.command.join(' ')}`);
      const code = await new Promise<number>((resolve) => {
        const child = spawn(
          process.execPath,
          [path.join(root, 'scripts', 'uqe.mjs'), ...job.command],
          { cwd: root, stdio: 'inherit', env: process.env },
        );
        child.on('close', (c) => resolve(c ?? 1));
        child.on('error', () => resolve(1));
      });
      await updateJob(root, job.id, {
        status: code === 0 ? 'done' : 'failed',
        finishedAt: new Date().toISOString(),
        exitCode: code,
      });
      if (once) return code;
    }
  }

  printErr('Usage: uqe queue list | add <cmd…> | worker | drain');
  return 2;
}

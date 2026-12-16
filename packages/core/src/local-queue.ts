import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createId } from '@uqe/shared';

export type QueueJobStatus = 'pending' | 'running' | 'done' | 'failed';

export interface QueueJob {
  readonly id: string;
  readonly command: string[];
  readonly projectSlug?: string;
  readonly createdAt: string;
  status: QueueJobStatus;
  startedAt?: string;
  finishedAt?: string;
  exitCode?: number;
  error?: string;
}

export interface LocalQueueState {
  readonly updatedAt: string;
  readonly jobs: QueueJob[];
}

const FILE = '.uqe/queue.json';

export function queuePath(repoRoot: string): string {
  return path.join(repoRoot, FILE);
}

export async function loadQueue(repoRoot: string): Promise<LocalQueueState> {
  try {
    return JSON.parse(await readFile(queuePath(repoRoot), 'utf8')) as LocalQueueState;
  } catch {
    return { updatedAt: new Date().toISOString(), jobs: [] };
  }
}

async function saveQueue(repoRoot: string, state: LocalQueueState): Promise<void> {
  const file = queuePath(repoRoot);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(
    file,
    `${JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2)}\n`,
    'utf8',
  );
}

export async function enqueueJob(
  repoRoot: string,
  command: string[],
  projectSlug?: string,
): Promise<QueueJob> {
  const state = await loadQueue(repoRoot);
  const job: QueueJob = {
    id: createId(),
    command,
    ...(projectSlug ? { projectSlug } : {}),
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
  state.jobs.push(job);
  await saveQueue(repoRoot, state);
  return job;
}

export async function updateJob(
  repoRoot: string,
  id: string,
  patch: Partial<QueueJob>,
): Promise<QueueJob | undefined> {
  const state = await loadQueue(repoRoot);
  const idx = state.jobs.findIndex((j) => j.id === id);
  if (idx < 0) return undefined;
  const next = { ...state.jobs[idx]!, ...patch } as QueueJob;
  state.jobs[idx] = next;
  await saveQueue(repoRoot, state);
  return next;
}

export function nextPending(state: LocalQueueState): QueueJob | undefined {
  return state.jobs.find((j) => j.status === 'pending');
}

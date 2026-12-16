import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ExecutionHistoryRecord } from './history-store.js';

export interface QuarantineEntry {
  readonly testId: string;
  readonly score: number;
  readonly failures: number;
  readonly runs: number;
  readonly quarantinedAt?: string;
  readonly reason?: string;
}

export interface QuarantineState {
  readonly updatedAt: string;
  readonly entries: Record<string, QuarantineEntry>;
}

const FILE = '.uqe/quarantine.json';
const DEFAULT_THRESHOLD = 0.4;
const WINDOW = 20;

export function quarantinePath(workingDirectory: string): string {
  return path.join(workingDirectory, FILE);
}

export async function loadQuarantine(workingDirectory: string): Promise<QuarantineState> {
  try {
    const raw = await readFile(quarantinePath(workingDirectory), 'utf8');
    return JSON.parse(raw) as QuarantineState;
  } catch {
    return { updatedAt: new Date().toISOString(), entries: {} };
  }
}

export async function saveQuarantine(
  workingDirectory: string,
  state: QuarantineState,
): Promise<void> {
  const file = quarantinePath(workingDirectory);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

export function computeFlakyScores(
  history: ReadonlyArray<ExecutionHistoryRecord>,
  threshold = DEFAULT_THRESHOLD,
): QuarantineState {
  const byTest = new Map<string, ExecutionHistoryRecord[]>();
  for (const item of history) {
    const list = byTest.get(item.testId) ?? [];
    list.push(item);
    byTest.set(item.testId, list);
  }

  const entries: Record<string, QuarantineEntry> = {};
  for (const [testId, runs] of byTest) {
    const window = runs.slice(-WINDOW);
    const failures = window.filter(
      (r) => r.status === 'failed' || r.status === 'error',
    ).length;
    const score = window.length === 0 ? 0 : failures / window.length;
    const entry: QuarantineEntry = {
      testId,
      score,
      failures,
      runs: window.length,
      ...(score >= threshold
        ? {
            quarantinedAt: new Date().toISOString(),
            reason: `Failure rate ${(score * 100).toFixed(0)}% over last ${window.length} runs`,
          }
        : {}),
    };
    entries[testId] = entry;
  }

  return { updatedAt: new Date().toISOString(), entries };
}

export function isQuarantined(state: QuarantineState, testId: string): boolean {
  return Boolean(state.entries[testId]?.quarantinedAt);
}

export function flakyTrend(
  history: ReadonlyArray<ExecutionHistoryRecord>,
  days: number,
): Array<{ day: string; total: number; failed: number; flakyRate: number }> {
  const cutoff = Date.now() - days * 86_400_000;
  const buckets = new Map<string, { total: number; failed: number }>();

  for (const item of history) {
    const ts = Date.parse(item.finishedAt);
    if (!Number.isFinite(ts) || ts < cutoff) continue;
    const day = new Date(ts).toISOString().slice(0, 10);
    const bucket = buckets.get(day) ?? { total: 0, failed: 0 };
    bucket.total += 1;
    if (item.status === 'failed' || item.status === 'error') bucket.failed += 1;
    buckets.set(day, bucket);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, v]) => ({
      day,
      total: v.total,
      failed: v.failed,
      flakyRate: v.total === 0 ? 0 : v.failed / v.total,
    }));
}

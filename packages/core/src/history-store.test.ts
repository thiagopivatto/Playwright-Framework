import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  appendExecutionHistory,
  readExecutionHistory,
  type ExecutionHistoryRecord,
} from './history-store.js';

describe('history-store', () => {
  it('appends and reads JSONL history newest-first', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'uqe-hist-'));
    const first: ExecutionHistoryRecord = {
      executionId: '1',
      engineId: 'api',
      testId: 't1',
      testName: 'one',
      status: 'passed',
      durationMs: 10,
      finishedAt: '2026-01-01T00:00:00.000Z',
      workingDirectory: dir,
      evidence: [],
    };
    const second: ExecutionHistoryRecord = {
      ...first,
      executionId: '2',
      testId: 't2',
      testName: 'two',
      status: 'failed',
      finishedAt: '2026-01-01T00:01:00.000Z',
    };

    await appendExecutionHistory(dir, first);
    await appendExecutionHistory(dir, second);

    const records = await readExecutionHistory(dir, 10);
    expect(records).toHaveLength(2);
    expect(records[0]?.executionId).toBe('2');
    expect(records[1]?.executionId).toBe('1');
  });
});

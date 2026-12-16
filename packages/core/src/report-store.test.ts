import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ExecutionHistoryRecord } from './history-store.js';
import { listReports, readReport, writeSuiteReport } from './report-store.js';

describe('report-store', () => {
  it('writes JSON and HTML suite reports', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'uqe-report-'));
    const executions: ExecutionHistoryRecord[] = [
      {
        executionId: '1',
        engineId: 'api',
        testId: 't1',
        testName: 'GET',
        status: 'passed',
        durationMs: 12,
        finishedAt: '2026-01-01T00:00:00.000Z',
        workingDirectory: dir,
        evidence: [],
      },
      {
        executionId: '2',
        engineId: 'database',
        testId: 't2',
        testName: 'SELECT',
        status: 'failed',
        durationMs: 5,
        finishedAt: '2026-01-01T00:01:00.000Z',
        workingDirectory: dir,
        evidence: [{ kind: 'database_result', uri: '/tmp/x.json' }],
        error: 'row count',
      },
    ];

    const written = await writeSuiteReport(dir, executions, 'suite-demo');
    expect(written.report.summary.total).toBe(2);
    expect(written.report.summary.passed).toBe(1);
    expect(written.report.summary.failed).toBe(1);

    const listed = await listReports(dir);
    expect(listed).toContain('suite-demo.json');
    expect(listed).toContain('latest.json');

    const loaded = await readReport(dir, 'latest');
    expect(loaded?.id).toBe('suite-demo');
  });
});

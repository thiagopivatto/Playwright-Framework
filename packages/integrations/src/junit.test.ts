import { describe, expect, it } from 'vitest';
import type { SuiteReport } from '@uqe/core';
import { suiteReportToJunit } from './junit.js';

describe('suiteReportToJunit', () => {
  it('emits a testsuite with pass and fail cases', () => {
    const report: SuiteReport = {
      id: 'suite-1',
      generatedAt: '2026-01-01T00:00:00.000Z',
      workingDirectory: '/tmp',
      summary: { total: 2, passed: 1, failed: 1, error: 0, other: 0, durationMs: 30 },
      executions: [
        {
          executionId: '1',
          engineId: 'api',
          testId: 't1',
          testName: 'GET',
          status: 'passed',
          durationMs: 10,
          finishedAt: '2026-01-01T00:00:00.000Z',
          workingDirectory: '/tmp',
          evidence: [],
        },
        {
          executionId: '2',
          engineId: 'database',
          testId: 't2',
          testName: 'SELECT',
          status: 'failed',
          durationMs: 20,
          finishedAt: '2026-01-01T00:00:01.000Z',
          workingDirectory: '/tmp',
          evidence: [],
          error: 'row count',
        },
      ],
    };

    const xml = suiteReportToJunit(report);
    expect(xml).toContain('<testsuite');
    expect(xml).toContain('failures="1"');
    expect(xml).toContain('<failure');
  });
});

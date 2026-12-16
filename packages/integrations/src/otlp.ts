import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SuiteReport } from '@uqe/core';

/**
 * Writes a JSON file shaped like a simplified OTLP span export (file sink).
 * Optional — no network push unless UQE_OTLP_ENDPOINT is set later.
 */
export async function writeOtlpFile(
  workingDirectory: string,
  report: SuiteReport,
): Promise<string> {
  const dir = path.join(workingDirectory, '.uqe', 'reports', 'otlp');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${report.id}.json`);
  const spans = report.executions.map((exec) => ({
    name: exec.testName,
    traceId: exec.executionId.replace(/[^a-f0-9]/gi, '').padEnd(32, '0').slice(0, 32),
    spanId: exec.executionId.replace(/[^a-f0-9]/gi, '').padEnd(16, '0').slice(0, 16),
    startTimeUnixNano: String((Date.parse(exec.finishedAt) - exec.durationMs) * 1e6),
    endTimeUnixNano: String(Date.parse(exec.finishedAt) * 1e6),
    attributes: {
      'uqe.engine': exec.engineId,
      'uqe.status': exec.status,
      'uqe.test_id': exec.testId,
    },
  }));
  await writeFile(file, `${JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans }] }] }, null, 2)}\n`, 'utf8');
  return file;
}

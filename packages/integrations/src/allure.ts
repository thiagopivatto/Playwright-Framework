import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SuiteReport } from '@uqe/core';

/** Minimal Allure-compatible result stubs (optional exporter). */
export async function writeAllureResults(
  workingDirectory: string,
  report: SuiteReport,
): Promise<string> {
  const dir = path.join(workingDirectory, '.uqe', 'reports', 'allure-results');
  await mkdir(dir, { recursive: true });

  for (const exec of report.executions) {
    const uuid = exec.executionId.replace(/[^a-zA-Z0-9_-]/g, '');
    const status =
      exec.status === 'passed' || exec.status === 'passed_with_healing'
        ? 'passed'
        : exec.status === 'failed'
          ? 'failed'
          : 'broken';
    const payload = {
      uuid,
      name: exec.testName,
      status,
      stage: 'finished',
      start: Date.parse(exec.finishedAt) - exec.durationMs,
      stop: Date.parse(exec.finishedAt),
      labels: [
        { name: 'framework', value: 'universal-qe' },
        { name: 'engine', value: exec.engineId },
      ],
    };
    await writeFile(path.join(dir, `${uuid}-result.json`), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }

  await writeFile(
    path.join(dir, 'environment.properties'),
    `framework=universal-qe\nsuite=${report.id}\n`,
    'utf8',
  );
  return dir;
}

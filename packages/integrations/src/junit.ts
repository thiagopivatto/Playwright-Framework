import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { SuiteReport } from '@uqe/core';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function suiteReportToJunit(report: SuiteReport): string {
  const cases = report.executions
    .map((item) => {
      const classname = escapeXml(item.engineId);
      const name = escapeXml(item.testName);
      const time = (item.durationMs / 1000).toFixed(3);
      if (item.status === 'passed' || item.status === 'passed_with_healing') {
        return `    <testcase classname="${classname}" name="${name}" time="${time}" />`;
      }
      const message = escapeXml(item.error ?? item.status);
      const tag = item.status === 'error' ? 'error' : 'failure';
      return `    <testcase classname="${classname}" name="${name}" time="${time}">\n      <${tag} message="${message}" />\n    </testcase>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="universal-qe" tests="${report.summary.total}" failures="${report.summary.failed}" errors="${report.summary.error}" time="${(
    report.summary.durationMs / 1000
  ).toFixed(3)}">
${cases}
</testsuite>
`;
}

export async function writeJunitReport(
  workingDirectory: string,
  report: SuiteReport,
  fileName = `${report.id}.junit.xml`,
): Promise<string> {
  const dir = path.join(workingDirectory, '.uqe', 'reports');
  await mkdir(dir, { recursive: true });
  const outPath = path.join(dir, fileName);
  await writeFile(outPath, suiteReportToJunit(report), 'utf8');
  const latest = path.join(dir, 'latest.junit.xml');
  await writeFile(latest, suiteReportToJunit(report), 'utf8');
  return outPath;
}

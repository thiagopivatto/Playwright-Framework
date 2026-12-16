#!/usr/bin/env node
/**
 * Emits a GitHub PR comment body from the latest suite report (item 35).
 * Usage: node scripts/pr-review-comment.mjs [projectRoot] >> comment.md
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.argv[2] || process.cwd();
const latest = path.join(root, '.uqe', 'reports', 'latest.json');

try {
  const report = JSON.parse(await readFile(latest, 'utf8'));
  const s = report.summary || {};
  const lines = [
    '## Universal QE results',
    '',
    `| Metric | Value |`,
    `| --- | --- |`,
    `| Passed | ${s.passed ?? 0} |`,
    `| Failed | ${s.failed ?? 0} |`,
    `| Error | ${s.error ?? 0} |`,
    `| Duration | ${s.durationMs ?? 0} ms |`,
    '',
    '<details><summary>Executions</summary>',
    '',
    ...(report.executions || []).map(
      (e) => `- **${e.status}** \`${e.engineId}\` ${e.testName} (${e.durationMs}ms)`,
    ),
    '',
    '</details>',
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
} catch {
  process.stdout.write('## Universal QE results\n\nNo `.uqe/reports/latest.json` found.\n');
  process.exitCode = 1;
}

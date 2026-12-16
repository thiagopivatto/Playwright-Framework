import { indexEvidenceArtifacts, listReports, readExecutionHistory, readReport } from '@uqe/core';
import { writeJunitReport } from '@uqe/integrations';
import { hasFlag, getFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

export async function cmdHistory(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const limit = Number(getFlag(argv, 'limit') ?? '20');
  const records = await readExecutionHistory(projectRoot, Number.isFinite(limit) ? limit : 20);
  if (records.length === 0) {
    println('No execution history yet. Run: npm run uqe -- run');
    return 0;
  }

  println('Recent executions');
  println('─────────────────');
  for (const item of records) {
    const when = item.finishedAt.replace('T', ' ').replace(/\.\d+Z$/, 'Z');
    println(
      `${when}  ${item.status.padEnd(8)}  ${item.engineId.padEnd(10)}  ${item.testName}  (${item.durationMs}ms)`,
    );
    if (item.error) {
      println(`  error: ${item.error}`);
    }
  }
  return 0;
}

export async function cmdReport(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const name = argv.find((a) => !a.startsWith('--')) ?? 'latest';
  const report = await readReport(projectRoot, name);
  if (!report) {
    const available = await listReports(projectRoot);
    printErr(`Report not found: ${name}`);
    if (available.length > 0) {
      printErr(`Available: ${available.join(', ')}`);
    } else {
      printErr('No reports yet. Run: npm run uqe -- run all');
    }
    return 1;
  }

  println(`Report: ${report.id}`);
  println(`When:   ${report.generatedAt}`);
  println(
    `Summary: ${report.summary.passed} passed / ${report.summary.failed} failed / ${report.summary.error} error / ${report.summary.total} total`,
  );
  println(`Duration: ${report.summary.durationMs} ms`);
  println(`JSON: .uqe/reports/${report.id}.json`);
  println(`HTML: .uqe/reports/${report.id}.html`);

  if (hasFlag(argv, 'junit')) {
    const junitPath = await writeJunitReport(projectRoot, report);
    println(`JUnit: ${junitPath}`);
  }

  return report.summary.failed + report.summary.error > 0 ? 1 : 0;
}

export async function cmdArtifacts(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const limit = Number(getFlag(argv, 'limit') ?? '30');
  const items = await indexEvidenceArtifacts(projectRoot, Number.isFinite(limit) ? limit : 30);
  if (items.length === 0) {
    println('No evidence artifacts yet.');
    return 0;
  }
  println('Evidence artifacts');
  println('──────────────────');
  for (const item of items) {
    println(`${item.modifiedAt}  ${item.kind.padEnd(16)}  ${item.relativePath}  (${item.sizeBytes} B)`);
  }
  return 0;
}

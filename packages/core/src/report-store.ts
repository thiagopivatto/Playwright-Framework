import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ExecutionHistoryRecord } from './history-store.js';

export interface SuiteReport {
  readonly id: string;
  readonly generatedAt: string;
  readonly workingDirectory: string;
  readonly summary: {
    readonly total: number;
    readonly passed: number;
    readonly failed: number;
    readonly error: number;
    readonly other: number;
    readonly durationMs: number;
  };
  readonly executions: ReadonlyArray<ExecutionHistoryRecord>;
}

const REPORTS_DIR = '.uqe/reports';

export function reportsDir(workingDirectory: string): string {
  return path.join(workingDirectory, REPORTS_DIR);
}

function summarize(executions: ReadonlyArray<ExecutionHistoryRecord>) {
  let passed = 0;
  let failed = 0;
  let error = 0;
  let other = 0;
  let durationMs = 0;
  for (const item of executions) {
    durationMs += item.durationMs;
    if (item.status === 'passed' || item.status === 'passed_with_healing') passed += 1;
    else if (item.status === 'failed') failed += 1;
    else if (item.status === 'error') error += 1;
    else other += 1;
  }
  return {
    total: executions.length,
    passed,
    failed,
    error,
    other,
    durationMs,
  };
}

export async function writeSuiteReport(
  workingDirectory: string,
  executions: ReadonlyArray<ExecutionHistoryRecord>,
  suiteId: string,
): Promise<{ jsonPath: string; htmlPath: string; report: SuiteReport }> {
  const dir = reportsDir(workingDirectory);
  await mkdir(dir, { recursive: true });

  const report: SuiteReport = {
    id: suiteId,
    generatedAt: new Date().toISOString(),
    workingDirectory,
    summary: summarize(executions),
    executions,
  };

  const jsonPath = path.join(dir, `${suiteId}.json`);
  const htmlPath = path.join(dir, `${suiteId}.html`);
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await writeFile(htmlPath, renderHtml(report), 'utf8');

  const latestJson = path.join(dir, 'latest.json');
  const latestHtml = path.join(dir, 'latest.html');
  await writeFile(latestJson, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await writeFile(latestHtml, renderHtml(report), 'utf8');

  return { jsonPath, htmlPath, report };
}

export async function listReports(workingDirectory: string): Promise<string[]> {
  try {
    const entries = await readdir(reportsDir(workingDirectory));
    return entries.filter((name) => name.endsWith('.json')).sort().reverse();
  } catch {
    return [];
  }
}

export async function readReport(
  workingDirectory: string,
  name: string,
): Promise<SuiteReport | undefined> {
  try {
    const file = name.endsWith('.json') ? name : `${name}.json`;
    const raw = await readFile(path.join(reportsDir(workingDirectory), file), 'utf8');
    return JSON.parse(raw) as SuiteReport;
  } catch {
    return undefined;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderHtml(report: SuiteReport): string {
  const rate = report.summary.total
    ? Math.round((report.summary.passed / report.summary.total) * 100)
    : 0;
  const rows = report.executions
    .map((item) => {
      const statusClass =
        item.status === 'passed' || item.status === 'passed_with_healing'
          ? 'ok'
          : item.status === 'failed'
            ? 'fail'
            : 'err';
      return `<tr>
  <td>${escapeHtml(item.finishedAt)}</td>
  <td><span class="pill ${statusClass}">${escapeHtml(item.status)}</span></td>
  <td>${escapeHtml(item.engineId)}</td>
  <td>${escapeHtml(item.testName)}</td>
  <td>${item.durationMs} ms</td>
  <td>${item.evidence.length}</td>
</tr>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>UQE Report ${escapeHtml(report.id)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700&family=Sora:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    :root { color-scheme: dark; --bg:#030507; --cyan:#22d3ee; --ok:#2dd4bf; --fail:#fb7185; --muted:#7f93a3; --line:rgba(34,211,238,.14); }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; font-family: Sora, system-ui, sans-serif; color: #e8f7ff; background:
      radial-gradient(900px 420px at 10% -10%, rgba(34,211,238,.28), transparent 55%),
      radial-gradient(600px 400px at 90% 100%, rgba(34,211,238,.12), transparent 55%),
      var(--bg); }
    main { max-width: 1040px; margin: 0 auto; padding: 40px 20px 64px; }
    .hero { display:flex; justify-content:space-between; gap:16px; flex-wrap:wrap; align-items:flex-end; margin-bottom: 28px; }
    h1 { margin: 0; font-size: clamp(1.6rem, 3vw, 2.4rem); letter-spacing: -.04em;
      background: linear-gradient(90deg,#fff,var(--cyan)); -webkit-background-clip:text; background-clip:text; color:transparent; }
    .meta { color: var(--muted); margin: 8px 0 0; font-family: "IBM Plex Mono", monospace; font-size: 12px; }
    .rate { min-width: 140px; padding: 14px 16px; border-radius: 16px; border: 1px solid var(--line);
      background: rgba(8,14,20,.88); box-shadow: 0 0 30px rgba(34,211,238,.15); }
    .rate strong { display:block; font-size: 2rem; color: var(--ok); }
    .meter { height: 8px; border-radius: 999px; background: rgba(255,255,255,.06); overflow:hidden; margin-top: 10px; }
    .meter > i { display:block; height:100%; width:${rate}%; background: linear-gradient(90deg,var(--ok),var(--cyan)); }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .card { background: rgba(14,16,28,.72); border: 1px solid var(--line); border-radius: 16px; padding: 16px;
      backdrop-filter: blur(12px); }
    .card span { color: var(--muted); font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
    .card strong { display: block; margin-top: 8px; font-size: 28px; }
    .card.pass strong { color: var(--ok); }
    .card.fail strong { color: var(--fail); }
    .panel { background: rgba(14,16,28,.72); border: 1px solid var(--line); border-radius: 18px; overflow: hidden;
      box-shadow: 0 24px 80px rgba(0,0,0,.45); }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 12px 14px; border-bottom: 1px solid var(--line); font-size: 14px; }
    th { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; background: rgba(0,0,0,.25); }
    tr:hover td { background: rgba(34,211,238,.04); }
    .pill { border-radius: 999px; padding: 3px 10px; font-size: 11px; font-weight: 800; letter-spacing: .04em; }
    .ok { background: rgba(52,245,197,.15); color: var(--ok); }
    .fail { background: rgba(255,77,109,.15); color: var(--fail); }
    .err { background: rgba(251,191,36,.15); color: #fbbf24; }
  </style>
</head>
<body>
  <main>
    <div class="hero">
      <div>
        <h1>Universal QE report</h1>
        <p class="meta">${escapeHtml(report.id)} · ${escapeHtml(report.generatedAt)}</p>
      </div>
      <div class="rate"><span>Pass rate</span><strong>${rate}%</strong><div class="meter"><i></i></div></div>
    </div>
    <div class="cards">
      <div class="card"><span>Total</span><strong>${report.summary.total}</strong></div>
      <div class="card pass"><span>Passed</span><strong>${report.summary.passed}</strong></div>
      <div class="card fail"><span>Failed</span><strong>${report.summary.failed}</strong></div>
      <div class="card"><span>Errors</span><strong>${report.summary.error}</strong></div>
      <div class="card"><span>Duration</span><strong>${report.summary.durationMs} ms</strong></div>
    </div>
    <div class="panel">
      <table>
        <thead>
          <tr><th>When</th><th>Status</th><th>Engine</th><th>Test</th><th>Duration</th><th>Evidence</th></tr>
        </thead>
        <tbody>
${rows || '<tr><td colspan="6">No executions</td></tr>'}
        </tbody>
      </table>
    </div>
  </main>
</body>
</html>
`;
}

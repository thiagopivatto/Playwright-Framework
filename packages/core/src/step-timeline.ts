import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface StepTimelineEntry {
  readonly index: number;
  readonly name: string;
  readonly kind: string;
  readonly passed: boolean;
  readonly durationMs?: number;
  readonly expected?: unknown;
  readonly actual?: unknown;
  readonly screenshotUri?: string;
  readonly error?: string;
}

export interface StepTimelineReport {
  readonly testId: string;
  readonly testName: string;
  readonly generatedAt: string;
  readonly status: string;
  readonly steps: ReadonlyArray<StepTimelineEntry>;
}

export async function writeStepTimelineHtml(
  workingDirectory: string,
  report: StepTimelineReport,
): Promise<{ jsonPath: string; htmlPath: string }> {
  const dir = path.join(workingDirectory, '.uqe', 'reports', 'timelines');
  await mkdir(dir, { recursive: true });
  const base = `${report.testId}-${Date.now()}`;
  const jsonPath = path.join(dir, `${base}.json`);
  const htmlPath = path.join(dir, `${base}.html`);
  await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await writeFile(htmlPath, renderTimelineHtml(report), 'utf8');
  const latestHtml = path.join(dir, 'latest.html');
  const latestJson = path.join(dir, 'latest.json');
  await writeFile(latestHtml, renderTimelineHtml(report), 'utf8');
  await writeFile(latestJson, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return { jsonPath, htmlPath };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderTimelineHtml(report: StepTimelineReport): string {
  const rows = report.steps
    .map((step) => {
      const cls = step.passed ? 'ok' : 'fail';
      const shot = step.screenshotUri
        ? `<a href="${escapeHtml(step.screenshotUri)}">screenshot</a>`
        : '—';
      return `<tr class="${cls}">
  <td>${step.index}</td>
  <td>${escapeHtml(step.kind)}</td>
  <td>${escapeHtml(step.name)}</td>
  <td><span class="pill ${cls}">${step.passed ? 'pass' : 'fail'}</span></td>
  <td>${step.durationMs ?? '—'} ms</td>
  <td>${escapeHtml(String(step.expected ?? ''))}</td>
  <td>${escapeHtml(String(step.actual ?? step.error ?? ''))}</td>
  <td>${shot}</td>
</tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>NL Timeline — ${escapeHtml(report.testName)}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700&family=Sora:wght@600;700&display=swap" rel="stylesheet" />
<style>
  :root { --bg:#030507; --card:rgba(8,14,20,.88); --ok:#2dd4bf; --fail:#fb7185; --text:#e8f7ff; --muted:#7f93a3; --cyan:#22d3ee; --line:rgba(34,211,238,.14); }
  * { box-sizing: border-box; }
  body { font-family: Sora, system-ui, sans-serif; color: var(--text); margin: 0; min-height: 100vh; padding: 2rem 1.25rem 3rem;
    background: radial-gradient(800px 400px at 0% 0%, rgba(34,211,238,.28), transparent 55%),
      radial-gradient(700px 360px at 100% 80%, rgba(34,211,238,.12), transparent 50%), var(--bg); }
  .wrap { max-width: 1100px; margin: 0 auto; }
  h1 { font-size: clamp(1.4rem, 3vw, 2rem); margin: 0; letter-spacing: -.03em;
    background: linear-gradient(90deg,#fff,var(--cyan)); -webkit-background-clip:text; background-clip:text; color:transparent; }
  .meta { color: var(--muted); margin: .5rem 0 1.5rem; font-family: "IBM Plex Mono", monospace; font-size: 12px; }
  .panel { background: var(--card); border: 1px solid var(--line); border-radius: 18px; overflow: auto; box-shadow: 0 24px 80px rgba(0,0,0,.45); }
  table { width: 100%; border-collapse: collapse; min-width: 760px; }
  th, td { text-align: left; padding: .75rem .85rem; border-bottom: 1px solid var(--line); font-size: .9rem; }
  th { color: var(--muted); font-size: 11px; letter-spacing: .06em; text-transform: uppercase; background: rgba(0,0,0,.28); }
  tr.fail { background: rgba(251,113,133,.08); }
  .pill { padding: .2rem .55rem; border-radius: 999px; font-size: .72rem; font-weight: 800; }
  .pill.ok { background: rgba(45,212,191,.18); color: var(--ok); }
  .pill.fail { background: rgba(251,113,133,.18); color: var(--fail); }
  a { color: var(--cyan); font-weight: 700; text-decoration: none; }
  a:hover { text-shadow: 0 0 12px rgba(34,211,238,.5); }
</style>
</head>
<body>
  <div class="wrap">
    <h1>${escapeHtml(report.testName)}</h1>
    <p class="meta">${escapeHtml(report.status)} · ${escapeHtml(report.generatedAt)} · ${report.steps.length} steps</p>
    <div class="panel">
      <table>
        <thead><tr><th>#</th><th>Kind</th><th>Name</th><th>Status</th><th>Duration</th><th>Expected</th><th>Actual</th><th>Evidence</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>
`;
}

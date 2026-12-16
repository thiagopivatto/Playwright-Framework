const DEVICES = [
  { value: '', label: 'Desktop (default)' },
  { value: 'iPhone SE', label: 'iPhone SE' },
  { value: 'iPhone 12', label: 'iPhone 12' },
  { value: 'iPhone 13', label: 'iPhone 13' },
  { value: 'iPhone 13 Pro', label: 'iPhone 13 Pro' },
  { value: 'iPhone 14', label: 'iPhone 14' },
  { value: 'iPhone 14 Pro', label: 'iPhone 14 Pro' },
  { value: 'iPhone 14 Pro Max', label: 'iPhone 14 Pro Max' },
  { value: 'Pixel 5', label: 'Pixel 5' },
  { value: 'Pixel 7', label: 'Pixel 7' },
  { value: 'Galaxy S8', label: 'Galaxy S8' },
  { value: 'Galaxy S9+', label: 'Galaxy S9+' },
  { value: 'iPad Mini', label: 'iPad Mini' },
  { value: 'iPad Pro 11', label: 'iPad Pro 11' },
  { value: 'Galaxy Tab S4', label: 'Galaxy Tab S4' },
];

const TITLES = {
  run: 'Execute',
  params: 'Parameters',
  config: 'Configure',
  history: 'History',
  evidence: 'Evidence',
  reports: 'Reports',
  insights: 'Analytics',
};

const textFields = [
  'projectName', 'application', 'projectSlug', 'projectOwner', 'projectDescription',
  'activeEnvironment', 'envLabel', 'webUrl', 'apiUrl', 'adminUrl', 'dbFile', 'databaseUrl',
  'linksText', 'variablesText', 'parametersText', 'secretsList',
  'credUsername', 'credEmail', 'credPasswordSecret', 'credTokenSecret', 'defaultCredential',
  'browser', 'defaultEngine', 'device', 'storageState', 'loginUrl',
  'apiTimeoutMs', 'dbTimeoutMs', 'timeoutMs', 'stepTimeoutMs', 'retries', 'workers',
  'quarantineThreshold', 'reportFormats',
];

const checkFields = [
  'headless', 'screenshotOnFinish', 'trace', 'video', 'dbAllowWrite', 'aiEnabled',
  'retryFlakyOnly', 'failFast', 'stepTimeline', 'quarantineEnabled',
  'blockHeadedInProd', 'blockWriteInProd',
];

let executionMode = 'normal';
let allTests = [];
let historyRaw = [];
let artifactsRaw = [];
let lastResults = [];
let statsCache = null;

function $(id) {
  return document.getElementById(id);
}

function fillDeviceSelects() {
  for (const id of ['runDevice', 'device']) {
    const sel = $(id);
    if (!sel) continue;
    const current = sel.value;
    sel.innerHTML = '';
    for (const d of DEVICES) {
      const opt = document.createElement('option');
      opt.value = d.value;
      opt.textContent = d.label;
      sel.appendChild(opt);
    }
    if (current) sel.value = current;
  }
}

function setBusy(busy) {
  document.querySelectorAll('.btn, .nav-btn, .seg-btn, select, input[type="checkbox"]').forEach((el) => {
    if (el.id === 'projectSelect' || el.classList.contains('nav-btn') || el.classList.contains('seg-btn')) {
      el.disabled = busy && (el.id?.startsWith('run') || el.id === 'projectSelect');
    }
  });
  for (const id of [
    'runSelectedBtn', 'runAllBtn', 'generateReportBtn', 'saveBtn', 'saveParamsBtn',
    'projectSelect', 'modeNormalBtn', 'modeParallelBtn',
  ]) {
    if ($(id)) $(id).disabled = busy;
  }
}

function setOutput(text) {
  $('output').textContent = text;
}

function appendOutput(text) {
  const el = $('output');
  el.textContent = `${el.textContent}\n${text}`.trim();
  el.scrollTop = el.scrollHeight;
}

function setExecutionMode(mode) {
  executionMode = mode === 'parallel' ? 'parallel' : 'normal';
  $('modeNormalBtn').classList.toggle('active', executionMode === 'normal');
  $('modeParallelBtn').classList.toggle('active', executionMode === 'parallel');
  $('parallelOptions').classList.toggle('show', executionMode === 'parallel');
}

function statusPill(status) {
  const s = String(status || 'other');
  const cls =
    s === 'passed' || s === 'passed_with_healing' || s === 'ok'
      ? 'ok'
      : s === 'failed' || s === false
        ? 'fail'
        : s === 'error'
          ? 'error'
          : 'other';
  return `<span class="pill ${cls}">${s === true ? 'ok' : s === false ? 'fail' : s}</span>`;
}

function readForm() {
  const data = {};
  for (const id of textFields) {
    const el = $(id);
    if (el) data[id] = el.value;
  }
  for (const id of checkFields) {
    const el = $(id);
    if (el) data[id] = el.checked;
  }
  data.apiTimeoutMs = Number(data.apiTimeoutMs || 30000);
  data.dbTimeoutMs = Number(data.dbTimeoutMs || 15000);
  data.timeoutMs = Number(data.timeoutMs || 60000);
  data.stepTimeoutMs = Number(data.stepTimeoutMs || 15000);
  data.retries = Number(data.retries || 0);
  data.workers = Number(
    executionMode === 'parallel' ? $('runWorkers')?.value || 4 : data.workers || 1,
  );
  data.quarantineThreshold = Number(data.quarantineThreshold || 0.4);
  const runDevice = $('runDevice')?.value;
  if (runDevice) data.device = runDevice;
  if ($('runDisplayMode')?.value === 'headed') data.headless = false;
  if ($('runDisplayMode')?.value === 'headless') data.headless = true;
  if ($('runVideo')) data.video = $('runVideo').checked;
  return data;
}

function fillForm(form) {
  for (const id of textFields) {
    if (form[id] !== undefined && form[id] !== null && $(id)) $(id).value = form[id];
  }
  for (const id of checkFields) {
    if ($(id)) $(id).checked = Boolean(form[id]);
  }
  setEnvChips(form.environmentNames || [], form.activeEnvironment);
  if ($('runDevice') && form.device !== undefined) $('runDevice').value = form.device || '';
  if ($('runDisplayMode')) $('runDisplayMode').value = form.headless === false ? 'headed' : 'headless';
  if ($('runVideo')) $('runVideo').checked = form.video !== false;
  if ($('runWorkers') && form.workers) {
    const w = String(form.workers);
    if ([...$('runWorkers').options].some((o) => o.value === w)) $('runWorkers').value = w;
  }
  if (Number(form.workers) > 1) setExecutionMode('parallel');
}

function setEnvChips(names, active) {
  const chips = $('envChips');
  const list = $('envNameList');
  if (list) {
    list.innerHTML = '';
    for (const name of names) {
      const opt = document.createElement('option');
      opt.value = name;
      list.appendChild(opt);
    }
  }
  if (!chips) return;
  if (!names?.length) {
    chips.innerHTML = '<span class="muted">Type a name and Save.</span>';
    return;
  }
  chips.innerHTML = names
    .map(
      (name) =>
        `<button type="button" class="env-chip ${name === active ? 'active' : ''}" data-env="${name}">${name}</button>`,
    )
    .join('');
  chips.querySelectorAll('.env-chip').forEach((btn) => {
    btn.addEventListener('click', () => useEnvironment(btn.dataset.env));
  });
}

function renderTestList(tests) {
  allTests = tests || [];
  const el = $('testList');
  if (!allTests.length) {
    el.innerHTML = '<p class="empty">No tests found in this project.</p>';
    return;
  }
  const groups = {};
  for (const t of allTests) {
    const g = t.group || t.kind.toUpperCase();
    (groups[g] ||= []).push(t);
  }
  el.innerHTML = Object.entries(groups)
    .map(([group, items]) => {
      const rows = items
        .map(
          (t) => `<label class="test-item">
            <input type="checkbox" data-test-id="${t.id}" ${t.kind === 'nl' || t.path === '(engine)' ? 'checked' : ''} />
            <span><strong>${t.name}</strong><div class="meta">${t.kind} · ${t.path}</div></span>
          </label>`,
        )
        .join('');
      return `<div class="test-group">${group}</div>${rows}`;
    })
    .join('');
}

function selectedTests() {
  return [...document.querySelectorAll('#testList input[type="checkbox"]:checked')]
    .map((input) => allTests.find((t) => t.id === input.dataset.testId))
    .filter(Boolean);
}

function setProjects(data) {
  const sel = $('projectSelect');
  sel.innerHTML = '';
  for (const slug of data.projects || []) {
    const opt = document.createElement('option');
    opt.value = slug;
    opt.textContent = slug === data.active ? `${slug} (active)` : slug;
    sel.appendChild(opt);
  }
  if (data.active) sel.value = data.active;
}

function drawLineChart(canvas, series, opts = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#010304';
  ctx.fillRect(0, 0, w, h);

  const pad = 28;
  const points = series || [];
  if (!points.length) {
    ctx.fillStyle = '#7f93a3';
    ctx.font = '12px Sora';
    ctx.fillText('No data yet', pad, h / 2);
    return;
  }

  const maxY = Math.max(1, ...points.map((p) => p.total || p.value || 0));
  const stepX = (w - pad * 2) / Math.max(1, points.length - 1);

  ctx.strokeStyle = 'rgba(34,211,238,0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = pad + ((h - pad * 2) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(w - pad, y);
    ctx.stroke();
  }

  const draw = (key, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = pad + i * stepX;
      const y = h - pad - ((p[key] || 0) / maxY) * (h - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    points.forEach((p, i) => {
      const x = pad + i * stepX;
      const y = h - pad - ((p[key] || 0) / maxY) * (h - pad * 2);
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  if (opts.dual) {
    draw('passed', '#2dd4bf');
    draw('failed', '#fb7185');
  } else {
    draw(opts.key || 'total', '#22d3ee');
  }

  ctx.fillStyle = '#7f93a3';
  ctx.font = '10px IBM Plex Mono';
  if (points[0]?.day) ctx.fillText(points[0].day.slice(5), pad, h - 8);
  if (points.at(-1)?.day) {
    const label = points.at(-1).day.slice(5);
    ctx.fillText(label, w - pad - ctx.measureText(label).width, h - 8);
  }
}

function drawBarChart(canvas, map) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#010304';
  ctx.fillRect(0, 0, w, h);
  const entries = Object.entries(map || {});
  if (!entries.length) {
    ctx.fillStyle = '#7f93a3';
    ctx.font = '12px Sora';
    ctx.fillText('No data yet', 24, h / 2);
    return;
  }
  const max = Math.max(1, ...entries.map(([, v]) => v));
  const gap = 12;
  const barW = (w - 40 - gap * (entries.length - 1)) / entries.length;
  entries.forEach(([label, value], i) => {
    const x = 20 + i * (barW + gap);
    const barH = (value / max) * (h - 50);
    const y = h - 30 - barH;
    const grad = ctx.createLinearGradient(0, y, 0, h - 30);
    grad.addColorStop(0, '#67e8f9');
    grad.addColorStop(1, '#0891b2');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = '#7f93a3';
    ctx.font = '10px Sora';
    ctx.fillText(label.slice(0, 10), x, h - 12);
    ctx.fillStyle = '#e8f7ff';
    ctx.fillText(String(value), x + 4, y - 6);
  });
}

function renderExecStats(stats) {
  statsCache = stats;
  const s = stats?.byStatus || {};
  $('execStats').innerHTML = `
    <div class="stat"><strong>${stats?.total ?? 0}</strong><span>Total</span></div>
    <div class="stat pass"><strong>${s.passed ?? 0}</strong><span>Passed</span></div>
    <div class="stat fail"><strong>${s.failed ?? 0}</strong><span>Failed</span></div>
    <div class="stat"><strong>${s.error ?? 0}</strong><span>Errors</span></div>`;
  drawLineChart($('miniChart'), stats?.timeline || [], { dual: true });
}

function renderAnalytics(stats, flaky) {
  const s = stats?.byStatus || {};
  $('analyticsStats').innerHTML = `
    <div class="stat"><strong>${stats?.total ?? 0}</strong><span>Runs</span></div>
    <div class="stat pass"><strong>${s.passed ?? 0}</strong><span>Passed</span></div>
    <div class="stat fail"><strong>${(s.failed || 0) + (s.error || 0)}</strong><span>Failed+</span></div>
    <div class="stat"><strong>${Math.round((stats?.durationMs || 0) / 1000)}s</strong><span>Duration</span></div>`;
  drawLineChart($('trendChart'), stats?.timeline || [], { dual: true });
  drawBarChart($('engineChart'), stats?.byEngine || {});

  const el = $('flaky');
  if (!flaky?.length) {
    el.innerHTML = '<p class="empty">No flaky data.</p>';
    return;
  }
  el.innerHTML = flaky
    .map((d) => {
      const pct = Math.round((d.flakyRate || 0) * 100);
      return `<div class="result-row">
        <span class="muted">${d.day}</span>
        <div class="meter"><span style="width:${pct}%"></span></div>
        <span>${d.failed}/${d.total} · ${pct}%</span>
      </div>`;
    })
    .join('');
}

function applyHistoryFilters() {
  const status = $('histFilterStatus').value;
  const engine = $('histFilterEngine').value;
  const sort = $('histSort').value;
  const q = $('histSearch').value.trim().toLowerCase();
  let rows = [...historyRaw];
  if (status) {
    rows = rows.filter((r) =>
      status === 'passed'
        ? r.status === 'passed' || r.status === 'passed_with_healing'
        : r.status === status,
    );
  }
  if (engine) rows = rows.filter((r) => r.engineId === engine);
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.testName || '').toLowerCase().includes(q) ||
        String(r.error || '').toLowerCase().includes(q) ||
        String(r.testId || '').toLowerCase().includes(q),
    );
  }
  rows.sort((a, b) => {
    if (sort === 'date-asc') return String(a.finishedAt).localeCompare(String(b.finishedAt));
    if (sort === 'duration-desc') return (b.durationMs || 0) - (a.durationMs || 0);
    if (sort === 'duration-asc') return (a.durationMs || 0) - (b.durationMs || 0);
    return String(b.finishedAt).localeCompare(String(a.finishedAt));
  });
  renderHistory(rows);
}

function renderHistory(records) {
  const el = $('history');
  if (!records.length) {
    el.innerHTML = '<p class="empty">No matching history.</p>';
    return;
  }
  el.innerHTML = `<table class="hist-table">
    <thead><tr><th>When</th><th>Status</th><th>Engine</th><th>Test</th><th>Duration</th></tr></thead>
    <tbody>
      ${records
        .map((r, i) => {
          const when = r.finishedAt
            ? r.finishedAt.replace('T', ' ').replace(/\.\d+Z$/, 'Z')
            : '-';
          return `<tr data-idx="${i}">
            <td>${when}</td>
            <td>${statusPill(r.status)}</td>
            <td>${r.engineId || ''}</td>
            <td>${r.testName || r.testId || ''}</td>
            <td>${r.durationMs ?? ''} ms</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>`;
  el.querySelectorAll('tr[data-idx]').forEach((tr) => {
    tr.addEventListener('click', () => {
      el.querySelectorAll('tr').forEach((x) => x.classList.remove('active'));
      tr.classList.add('active');
      const r = records[Number(tr.dataset.idx)];
      $('historyDetail').innerHTML = `<pre class="mono" style="white-space:pre-wrap;margin:0">${JSON.stringify(r, null, 2)}</pre>`;
    });
  });
}

function applyEvidenceFilters() {
  const kind = $('evFilterKind').value;
  const sort = $('evSort').value;
  const q = $('evSearch').value.trim().toLowerCase();
  let rows = [...artifactsRaw];
  if (kind) rows = rows.filter((a) => a.kind === kind);
  if (q) rows = rows.filter((a) => String(a.relativePath).toLowerCase().includes(q));
  rows.sort((a, b) => {
    if (sort === 'date-asc') return String(a.modifiedAt).localeCompare(String(b.modifiedAt));
    if (sort === 'size-desc') return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    if (sort === 'size-asc') return (a.sizeBytes || 0) - (b.sizeBytes || 0);
    return String(b.modifiedAt).localeCompare(String(a.modifiedAt));
  });
  renderArtifacts(rows);
}

function renderArtifacts(artifacts) {
  const el = $('artifacts');
  if (!artifacts.length) {
    el.innerHTML = '<p class="empty">No matching evidence.</p>';
    return;
  }
  el.innerHTML = artifacts
    .slice(0, 60)
    .map((a) => {
      const when = a.modifiedAt.replace('T', ' ').replace(/\.\d+Z$/, 'Z');
      const kb = Math.max(1, Math.round((a.sizeBytes || 0) / 1024));
      const isImage = a.kind === 'screenshot' || /\.(png|jpe?g|webp)$/i.test(a.relativePath);
      const isVideo = a.kind === 'video' || /\.(webm|mp4)$/i.test(a.relativePath);
      let media = `<div class="artifact-thumb" style="display:grid;place-items:center;color:var(--muted);font:700 11px var(--font)">${a.kind}</div>`;
      if (isImage) media = `<img class="artifact-thumb" src="${a.url}" alt="" loading="lazy" />`;
      if (isVideo) {
        media = `<video class="artifact-thumb" src="${a.url}" controls preload="metadata"></video>`;
      }
      return `<article class="artifact-card">
        ${media}
        <span class="artifact-kind">${a.kind}</span>
        <div class="muted">${when} · ${kb} KB</div>
        <div class="mono">${a.relativePath}</div>
        <div class="list-links"><a href="${a.url}" target="_blank" rel="noreferrer">Open</a></div>
      </article>`;
    })
    .join('');
}

function setReports(reports) {
  const el = $('reports');
  if (!reports?.length) {
    el.innerHTML = '<p class="empty">No reports yet.</p>';
    return;
  }
  el.innerHTML = reports
    .map((r) => {
      const total = r.summary?.total || 0;
      const passed = r.summary?.passed || 0;
      const failed = r.summary?.failed || 0;
      const errors = r.summary?.error || 0;
      const rate = total ? Math.round((passed / total) * 100) : 0;
      const when = r.generatedAt
        ? r.generatedAt.replace('T', ' ').replace(/\.\d+Z$/, 'Z')
        : '';
      const links = [
        r.htmlUrl ? `<a href="${r.htmlUrl}" target="_blank" rel="noreferrer">HTML</a>` : '',
        r.jsonUrl ? `<a href="${r.jsonUrl}" target="_blank" rel="noreferrer">JSON</a>` : '',
        r.junitUrl ? `<a href="${r.junitUrl}" target="_blank" rel="noreferrer">JUnit</a>` : '',
      ]
        .filter(Boolean)
        .join('');
      return `<article class="report-card">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div><strong>${r.id}</strong><div class="muted">${when} · ${rate}%</div></div>
          <div class="list-links">${links}</div>
        </div>
        <div class="meter"><span style="width:${rate}%"></span></div>
        <div class="stat-row">
          <div class="stat"><strong>${total}</strong><span>Total</span></div>
          <div class="stat pass"><strong>${passed}</strong><span>Passed</span></div>
          <div class="stat fail"><strong>${failed}</strong><span>Failed</span></div>
          <div class="stat"><strong>${errors}</strong><span>Errors</span></div>
        </div>
      </article>`;
    })
    .join('');
}

function setSecrets(secrets) {
  const el = $('secretsListView');
  if (!secrets?.length) {
    el.innerHTML = '<p class="empty">No secrets.</p>';
    return;
  }
  el.innerHTML = `<table class="hist-table"><thead><tr><th>Name</th><th>Value</th><th>Size</th></tr></thead><tbody>
    ${secrets.map((s) => `<tr><td class="mono">${s.name}</td><td>••••••••</td><td>${s.bytes ?? 0} B</td></tr>`).join('')}
  </tbody></table>`;
}

function renderRunResults(results) {
  lastResults = results || [];
  const el = $('runResults');
  $('resultsMeta').textContent = lastResults.length
    ? `${lastResults.filter((r) => r.ok).length}/${lastResults.length} passed`
    : '—';
  if (!lastResults.length) {
    el.innerHTML = '<p class="empty">No run yet.</p>';
    return;
  }
  el.innerHTML = lastResults
    .map(
      (r, i) => `<div class="result-row" data-ri="${i}">
        ${statusPill(r.ok ? 'ok' : 'fail')}
        <div><strong>${r.name || r.id}</strong><div class="muted">${r.kind}</div></div>
        <span class="mono">exit ${r.code}</span>
      </div>`,
    )
    .join('');
  el.querySelectorAll('.result-row').forEach((row) => {
    row.addEventListener('click', () => {
      el.querySelectorAll('.result-row').forEach((x) => x.classList.remove('active'));
      row.classList.add('active');
      const r = lastResults[Number(row.dataset.ri)];
      $('resultDetail').innerHTML = `<pre class="mono" style="white-space:pre-wrap;margin:0">${JSON.stringify(r, null, 2)}</pre>`;
    });
  });
}

async function loadProjects() {
  const data = await fetch('/api/projects').then((r) => r.json());
  setProjects(data);
  return data;
}

async function loadTests() {
  const data = await fetch('/api/tests').then((r) => r.json());
  renderTestList(data.tests || []);
}

async function loadStats() {
  const data = await fetch('/api/stats?limit=200').then((r) => r.json());
  renderExecStats(data.stats);
  return data.stats;
}

async function loadHistory() {
  const data = await fetch('/api/history?limit=100').then((r) => r.json());
  historyRaw = data.records || [];
  const engines = [...new Set(historyRaw.map((r) => r.engineId).filter(Boolean))];
  const sel = $('histFilterEngine');
  const cur = sel.value;
  sel.innerHTML = '<option value="">All</option>' + engines.map((e) => `<option value="${e}">${e}</option>`).join('');
  if (cur) sel.value = cur;
  applyHistoryFilters();
}

async function loadArtifacts() {
  const data = await fetch('/api/artifacts?limit=80').then((r) => r.json());
  artifactsRaw = data.artifacts || [];
  applyEvidenceFilters();
}

async function loadReports() {
  const data = await fetch('/api/reports').then((r) => r.json());
  setReports(data.reports || []);
}

async function loadFlakyAndAnalytics() {
  const [stats, flaky] = await Promise.all([
    fetch('/api/stats?limit=200').then((r) => r.json()),
    fetch('/api/flaky?days=30').then((r) => r.json()),
  ]);
  renderAnalytics(stats.stats, flaky.trend || []);
  renderExecStats(stats.stats);
}

async function loadSecrets() {
  const data = await fetch('/api/secrets').then((r) => r.json());
  setSecrets(data.secrets || []);
}

async function loadParamsPreview() {
  const data = await fetch('/api/params').then((r) => r.json());
  $('paramsPreview').textContent = JSON.stringify(data.bag || {}, null, 2);
}

async function refreshPanels() {
  await Promise.all([
    loadHistory(),
    loadReports(),
    loadArtifacts(),
    loadFlakyAndAnalytics(),
    loadSecrets(),
    loadParamsPreview(),
    loadTests(),
  ]);
}

async function loadConfig() {
  const data = await fetch('/api/config').then((r) => r.json());
  fillForm(data.form);
  $('configPath').textContent = data.path || '';
  await refreshPanels();
}

async function saveConfig() {
  setBusy(true);
  try {
    const res = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(readForm()),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.message || 'Save failed');
    fillForm(data.form);
    setOutput('Configuration saved.');
  } catch (e) {
    setOutput(`Save failed: ${e.message}`);
  } finally {
    setBusy(false);
  }
}

async function useEnvironment(name) {
  setBusy(true);
  try {
    const res = await fetch('/api/env/use', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ env: name }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.message || 'Switch failed');
    fillForm(data.form);
    await loadParamsPreview();
  } catch (e) {
    setOutput(e.message);
  } finally {
    setBusy(false);
  }
}

async function saveSecret() {
  const name = $('secretName').value.trim();
  const value = $('secretValue').value;
  if (!name) return setOutput('Secret name required');
  const res = await fetch('/api/secrets', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, value }),
  });
  const data = await res.json();
  if (!data.ok) return setOutput(data.message || 'Failed');
  $('secretValue').value = '';
  setSecrets(data.secrets || []);
  setOutput(`Secret saved: ${data.name}`);
}

async function deleteSecret() {
  const name = $('secretName').value.trim();
  if (!name || !confirm(`Delete ${name}?`)) return;
  const res = await fetch('/api/secrets', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const data = await res.json();
  setSecrets(data.secrets || []);
  setOutput(data.ok ? `Deleted ${name}` : data.message);
}

async function runSelected(modeOverride) {
  const tests =
    modeOverride === 'all'
      ? [{ id: 'engine:all', kind: 'all', path: '(suite)', name: 'Full suite + report' }]
      : selectedTests();
  if (!tests.length) {
    setOutput('Select at least one test case.');
    return;
  }
  setBusy(true);
  switchTab('run');
  const headed = $('runDisplayMode').value === 'headed';
  const device = $('runDevice').value;
  const workers = Number($('runWorkers').value || 4);
  const video = $('runVideo').checked;
  setOutput(
    `Running ${tests.length} case(s) · mode=${executionMode}${executionMode === 'parallel' ? ` · workers=${workers}` : ''} · video=${video}…`,
  );
  try {
    const payload = {
      target: 'selected',
      tests,
      headed,
      mode: executionMode,
      workers: executionMode === 'parallel' ? workers : 1,
      video,
      config: readForm(),
      tag: $('runTag').value.trim(),
      device,
      path: $('runApiPath').value.trim(),
      query: $('runDbQuery').value.trim(),
      visual: $('runVisual').value.trim(),
      shard: $('runShard').value.trim(),
      trace: $('runCapture').value === 'trace' || $('trace')?.checked,
    };
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setOutput(
      [
        `ok=${data.ok} code=${data.code} mode=${data.mode || executionMode}`,
        '',
        data.stdout || '',
        data.stderr || '',
      ]
        .join('\n')
        .trim(),
    );
    renderRunResults(
      data.results ||
        tests.map((t) => ({
          id: t.id,
          name: t.name,
          kind: t.kind,
          ok: data.ok,
          code: data.code,
        })),
    );
    await refreshPanels();
  } catch (e) {
    setOutput(`Run failed: ${e.message}`);
  } finally {
    setBusy(false);
  }
}

async function generateReport() {
  setBusy(true);
  switchTab('reports');
  setOutput('Generating suite report…');
  try {
    const res = await fetch('/api/reports/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: executionMode,
        workers: executionMode === 'parallel' ? Number($('runWorkers').value || 4) : 1,
        headed: $('runDisplayMode').value === 'headed',
        device: $('runDevice').value,
      }),
    });
    const data = await res.json();
    setOutput([data.stdout || '', data.stderr || ''].join('\n').trim() || `exit ${data.code}`);
    setReports(data.reports || []);
    await refreshPanels();
  } catch (e) {
    setOutput(e.message);
  } finally {
    setBusy(false);
  }
}

function switchTab(name) {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const active = btn.dataset.tab === name;
    btn.classList.toggle('active', active);
  });
  document.querySelectorAll('.view').forEach((view) => {
    const active = view.dataset.view === name;
    view.classList.toggle('active', active);
    view.hidden = !active;
  });
  $('pageTitle').textContent = TITLES[name] || name;
}

async function boot() {
  fillDeviceSelects();
  setExecutionMode('normal');
  const pill = $('connection');
  try {
    const health = await fetch('/api/health').then((r) => r.json());
    pill.textContent = health.ok ? `Online · ${health.projectSlug}` : 'Unavailable';
    pill.className = `status-pill ${health.ok ? 'ok' : 'bad'}`;
    await loadProjects();
    await loadConfig();
  } catch {
    pill.textContent = 'Offline';
    pill.className = 'status-pill bad';
    setOutput('Dashboard offline. Run: npm run serve');
  }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

$('modeNormalBtn').addEventListener('click', () => setExecutionMode('normal'));
$('modeParallelBtn').addEventListener('click', () => setExecutionMode('parallel'));
$('runSelectedBtn').addEventListener('click', () => runSelected());
$('runAllBtn').addEventListener('click', () => runSelected('all'));
$('selectAllTestsBtn').addEventListener('click', () => {
  document.querySelectorAll('#testList input[type="checkbox"]').forEach((c) => {
    c.checked = true;
  });
});
$('selectNoneTestsBtn').addEventListener('click', () => {
  document.querySelectorAll('#testList input[type="checkbox"]').forEach((c) => {
    c.checked = false;
  });
});
$('refreshTestsBtn').addEventListener('click', () => loadTests());
$('refreshStatsBtn').addEventListener('click', () => loadStats());
$('clearOutputBtn').addEventListener('click', () => setOutput(''));
$('saveBtn').addEventListener('click', saveConfig);
$('reloadBtn').addEventListener('click', () => loadConfig());
$('saveParamsBtn').addEventListener('click', saveConfig);
$('reloadParamsBtn').addEventListener('click', () => loadConfig());
$('saveSecretBtn').addEventListener('click', saveSecret);
$('deleteSecretBtn').addEventListener('click', deleteSecret);
$('refreshSecretsBtn').addEventListener('click', loadSecrets);
$('generateReportBtn').addEventListener('click', generateReport);
$('refreshHistoryBtn').addEventListener('click', loadHistory);
$('refreshEvidenceBtn').addEventListener('click', loadArtifacts);
$('refreshReportsBtn').addEventListener('click', loadReports);
$('refreshFlakyBtn').addEventListener('click', loadFlakyAndAnalytics);

['histFilterStatus', 'histFilterEngine', 'histSort', 'histSearch'].forEach((id) => {
  $(id).addEventListener('input', applyHistoryFilters);
  $(id).addEventListener('change', applyHistoryFilters);
});
['evFilterKind', 'evSort', 'evSearch'].forEach((id) => {
  $(id).addEventListener('input', applyEvidenceFilters);
  $(id).addEventListener('change', applyEvidenceFilters);
});

$('projectSelect').addEventListener('change', async (event) => {
  setBusy(true);
  try {
    const res = await fetch('/api/projects/use', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: event.target.value }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.message || 'Switch failed');
    const health = await fetch('/api/health').then((r) => r.json());
    $('connection').textContent = `Online · ${health.projectSlug}`;
    $('connection').className = 'status-pill ok';
    await loadProjects();
    await loadConfig();
  } catch (e) {
    setOutput(e.message);
  } finally {
    setBusy(false);
  }
});

boot();

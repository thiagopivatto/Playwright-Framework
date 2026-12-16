#!/usr/bin/env node
/**
 * Universal QE — unified control plane (UI + API).
 * Primary surface for configure → run → history → evidence → reports.
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, access, readdir, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC = path.join(__dirname, 'public');
const ACTIVE_FILE = path.join(ROOT, '.uqe', 'active-project');
const PORT = Number(process.env.UQE_DASHBOARD_PORT ?? 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.xml': 'application/xml; charset=utf-8',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body, null, 2));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function readActiveSlug() {
  try {
    return (await readFile(ACTIVE_FILE, 'utf8')).trim() || undefined;
  } catch {
    return undefined;
  }
}

async function setActiveSlug(slug) {
  await mkdir(path.dirname(ACTIVE_FILE), { recursive: true });
  await writeFile(ACTIVE_FILE, `${slug}\n`, 'utf8');
}

async function listProjects() {
  const dir = path.join(ROOT, 'projects');
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== '_shared')
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

async function resolveProjectRoot() {
  const active = await readActiveSlug();
  if (active) {
    const dir = path.join(ROOT, 'projects', active);
    if (existsSync(dir)) return { slug: active, root: dir };
  }
  const slugs = await listProjects();
  if (slugs.length === 1) {
    return { slug: slugs[0], root: path.join(ROOT, 'projects', slugs[0]) };
  }
  // Legacy root config
  if (existsSync(path.join(ROOT, '.uqe', 'config.yaml'))) {
    return { slug: '(repo-root)', root: ROOT };
  }
  return { slug: active ?? '(none)', root: ROOT };
}

function pathsFor(projectRoot) {
  return {
    config: path.join(projectRoot, '.uqe', 'config.yaml'),
    history: path.join(projectRoot, '.uqe', 'history', 'executions.jsonl'),
    evidence: path.join(projectRoot, '.uqe', 'evidence'),
    reports: path.join(projectRoot, '.uqe', 'reports'),
    timelines: path.join(projectRoot, '.uqe', 'reports', 'timelines'),
    nlDir: path.join(projectRoot, 'tests', 'nl'),
  };
}

function defaultConfig() {
  return {
    project: { name: 'My Project', slug: 'my-project', application: 'My App' },
    defaultEngine: 'playwright',
    activeEnvironment: 'local',
    environments: {
      local: {
        baseUrl: 'https://www.thiagopivatto.com/',
        apiBaseUrl: 'https://httpbin.org',
        variables: {},
        secrets: [],
      },
    },
    execution: {
      timeoutMs: 60000,
      stepTimeoutMs: 15000,
      retries: 0,
      retryFlakyOnly: true,
      workers: 1,
      failFast: false,
    },
    reporting: {
      formats: ['json', 'html', 'junit'],
      stepTimeline: true,
    },
    policy: { blockHeadedInProd: true, blockWriteInProd: true },
    quarantine: { enabled: false, threshold: 0.4 },
    auth: {},
    engines: {
      playwright: {
        browser: 'chromium',
        headless: true,
        screenshotOnFinish: true,
        trace: false,
        video: true,
      },
      api: { timeoutMs: 30000 },
      database: {
        driver: 'sqlite',
        database: '.uqe/data/local.db',
        allowWrite: false,
        timeoutMs: 15000,
      },
    },
    ai: { enabled: false },
  };
}

async function loadConfig(configPath) {
  try {
    await access(configPath);
    const raw = await readFile(configPath, 'utf8');
    return { ...(defaultConfig()), ...(parseYaml(raw) ?? {}) };
  } catch {
    return defaultConfig();
  }
}

function bool(v, fallback = false) {
  if (v === undefined || v === null || v === '') return fallback;
  return v === true || v === 'true' || v === 1 || v === '1';
}

function normalizeUrl(value, { trailingSlash = false } = {}) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (trailingSlash) return raw.endsWith('/') ? raw : `${raw}/`;
  return raw.replace(/\/$/, '');
}

function parseKvLines(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function kvToLines(map) {
  return Object.entries(map || {})
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

function emptyEnv(label = '') {
  return {
    label,
    baseUrl: '',
    apiBaseUrl: '',
    databaseUrl: '',
    adminUrl: '',
    links: {},
    variables: {},
    secrets: [],
    credentials: {},
  };
}

function normalizeConfig(input, previous = {}) {
  const base = defaultConfig();
  const prev = previous && typeof previous === 'object' ? previous : {};
  const envName = String(input.activeEnvironment || prev.activeEnvironment || 'local').trim() || 'local';
  const webUrl = normalizeUrl(input.webUrl || input.baseUrl || '', { trailingSlash: true });
  const apiUrl = normalizeUrl(input.apiUrl || input.apiBaseUrl || '');
  const databaseUrl = String(input.databaseUrl || '').trim();
  const adminUrl = normalizeUrl(input.adminUrl || '');
  const dbFile = String(input.dbFile || input.database || '.uqe/data/local.db').trim();
  const formatsRaw = input.reportFormats ?? input.formats ?? 'json,html,junit';
  const formats = String(formatsRaw)
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const environments = { ...(prev.environments || base.environments) };
  const current = {
    ...(environments[envName] || emptyEnv(envName)),
  };
  if (webUrl) current.baseUrl = webUrl;
  if (apiUrl) current.apiBaseUrl = apiUrl;
  if (databaseUrl) current.databaseUrl = databaseUrl;
  else delete current.databaseUrl;
  if (adminUrl) current.adminUrl = adminUrl;
  else delete current.adminUrl;
  if (input.envLabel) current.label = String(input.envLabel);
  if (typeof input.variablesText === 'string') current.variables = parseKvLines(input.variablesText);
  if (typeof input.linksText === 'string') current.links = parseKvLines(input.linksText);
  if (typeof input.secretsList === 'string') {
    current.secrets = input.secretsList
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (input.credUsername || input.credPasswordSecret || input.credTokenSecret) {
    current.credentials = {
      ...(current.credentials || {}),
      default: {
        ...(current.credentials?.default || {}),
        ...(input.credUsername ? { username: String(input.credUsername) } : {}),
        ...(input.credEmail ? { email: String(input.credEmail) } : {}),
        ...(input.credPasswordSecret
          ? { passwordSecret: String(input.credPasswordSecret) }
          : {}),
        ...(input.credTokenSecret ? { tokenSecret: String(input.credTokenSecret) } : {}),
      },
    };
  }
  environments[envName] = current;

  const parameters =
    typeof input.parametersText === 'string'
      ? parseKvLines(input.parametersText)
      : prev.parameters || {};

  return {
    project: {
      name: String(input.projectName || input.project?.name || prev.project?.name || base.project.name),
      slug: String(input.projectSlug || input.project?.slug || prev.project?.slug || base.project.slug),
      application: String(
        input.application || input.project?.application || prev.project?.application || base.project.application,
      ),
      ...(input.projectDescription || prev.project?.description
        ? { description: String(input.projectDescription || prev.project.description) }
        : {}),
      ...(input.projectOwner || prev.project?.owner
        ? { owner: String(input.projectOwner || prev.project.owner) }
        : {}),
    },
    defaultEngine: String(input.defaultEngine || prev.defaultEngine || 'playwright'),
    activeEnvironment: envName,
    environments,
    parameters,
    execution: {
      timeoutMs: Number(input.timeoutMs || prev.execution?.timeoutMs || 60000),
      stepTimeoutMs: Number(input.stepTimeoutMs || prev.execution?.stepTimeoutMs || 15000),
      retries: Number(input.retries ?? prev.execution?.retries ?? 0),
      retryFlakyOnly: bool(input.retryFlakyOnly, prev.execution?.retryFlakyOnly !== false),
      workers: Number(input.workers || prev.execution?.workers || 1),
      failFast: bool(input.failFast, prev.execution?.failFast === true),
    },
    reporting: {
      formats: formats.length ? formats : ['json', 'html', 'junit'],
      stepTimeline: bool(input.stepTimeline, prev.reporting?.stepTimeline !== false),
    },
    policy: {
      blockHeadedInProd: bool(input.blockHeadedInProd, prev.policy?.blockHeadedInProd !== false),
      blockWriteInProd: bool(input.blockWriteInProd, prev.policy?.blockWriteInProd !== false),
    },
    quarantine: {
      enabled: bool(input.quarantineEnabled, prev.quarantine?.enabled === true),
      threshold: Number(input.quarantineThreshold ?? prev.quarantine?.threshold ?? 0.4),
    },
    auth: {
      ...(input.storageState || prev.auth?.storageState
        ? { storageState: String(input.storageState || prev.auth.storageState) }
        : {}),
      ...(input.loginUrl || prev.auth?.loginUrl
        ? { loginUrl: String(input.loginUrl || prev.auth.loginUrl) }
        : {}),
      ...(input.defaultCredential || prev.auth?.defaultCredential
        ? { defaultCredential: String(input.defaultCredential || prev.auth.defaultCredential) }
        : { defaultCredential: 'default' }),
    },
    engines: {
      playwright: {
        browser: ['chromium', 'firefox', 'webkit'].includes(input.browser)
          ? input.browser
          : prev.engines?.playwright?.browser || 'chromium',
        headless: bool(input.headless, prev.engines?.playwright?.headless !== false),
        screenshotOnFinish: bool(
          input.screenshotOnFinish,
          prev.engines?.playwright?.screenshotOnFinish !== false,
        ),
        trace: bool(input.trace, prev.engines?.playwright?.trace === true),
        video: bool(input.video, prev.engines?.playwright?.video !== false),
        ...(input.device || prev.engines?.playwright?.device
          ? { device: String(input.device || prev.engines.playwright.device) }
          : {}),
        ...(input.storageState || prev.engines?.playwright?.storageState
          ? { storageState: String(input.storageState || prev.engines.playwright.storageState) }
          : {}),
      },
      api: {
        timeoutMs: Number(input.apiTimeoutMs || prev.engines?.api?.timeoutMs || 30000),
      },
      database: {
        driver: databaseUrl ? 'postgres' : 'sqlite',
        database: dbFile || '.uqe/data/local.db',
        allowWrite: bool(input.dbAllowWrite, prev.engines?.database?.allowWrite === true),
        timeoutMs: Number(input.dbTimeoutMs || prev.engines?.database?.timeoutMs || 15000),
        ...(databaseUrl ? { connectionString: databaseUrl } : {}),
      },
    },
    ai: {
      enabled: bool(input.aiEnabled, prev.ai?.enabled === true),
    },
  };
}

function toFormView(config) {
  const envName = config.activeEnvironment || 'local';
  const env = config.environments?.[envName] || {};
  const pw = config.engines?.playwright || {};
  const api = config.engines?.api || {};
  const db = config.engines?.database || {};
  const ex = config.execution || {};
  const rep = config.reporting || {};
  const pol = config.policy || {};
  const q = config.quarantine || {};
  const auth = config.auth || {};
  const cred = env.credentials?.default || env.credentials?.[auth.defaultCredential] || {};
  return {
    projectName: config.project?.name ?? '',
    projectSlug: config.project?.slug ?? '',
    application: config.project?.application ?? '',
    projectDescription: config.project?.description ?? '',
    projectOwner: config.project?.owner ?? '',
    activeEnvironment: envName,
    envLabel: env.label ?? envName,
    environmentNames: Object.keys(config.environments || {}),
    webUrl: env.baseUrl ?? '',
    apiUrl: env.apiBaseUrl ?? '',
    adminUrl: env.adminUrl ?? '',
    databaseUrl: env.databaseUrl ?? db.connectionString ?? '',
    variablesText: kvToLines(env.variables || {}),
    linksText: kvToLines(env.links || {}),
    parametersText: kvToLines(config.parameters || {}),
    secretsList: Array.isArray(env.secrets) ? env.secrets.join(', ') : '',
    credUsername: cred.username ?? '',
    credEmail: cred.email ?? '',
    credPasswordSecret: cred.passwordSecret ?? 'password',
    credTokenSecret: cred.tokenSecret ?? '',
    defaultCredential: auth.defaultCredential ?? 'default',
    dbFile: db.database ?? '.uqe/data/local.db',
    dbAllowWrite: db.allowWrite === true,
    dbTimeoutMs: db.timeoutMs ?? 15000,
    defaultEngine: config.defaultEngine ?? 'playwright',
    browser: pw.browser ?? 'chromium',
    device: pw.device ?? '',
    headless: pw.headless !== false,
    screenshotOnFinish: pw.screenshotOnFinish !== false,
    trace: pw.trace === true,
    video: pw.video !== false,
    apiTimeoutMs: api.timeoutMs ?? 30000,
    timeoutMs: ex.timeoutMs ?? 60000,
    stepTimeoutMs: ex.stepTimeoutMs ?? 15000,
    retries: ex.retries ?? 0,
    retryFlakyOnly: ex.retryFlakyOnly !== false,
    workers: ex.workers ?? 1,
    failFast: ex.failFast === true,
    reportFormats: Array.isArray(rep.formats) ? rep.formats.join(',') : 'json,html,junit',
    stepTimeline: rep.stepTimeline !== false,
    blockHeadedInProd: pol.blockHeadedInProd !== false,
    blockWriteInProd: pol.blockWriteInProd !== false,
    quarantineEnabled: q.enabled === true,
    quarantineThreshold: q.threshold ?? 0.4,
    storageState: auth.storageState ?? pw.storageState ?? '',
    loginUrl: auth.loginUrl ?? '',
    aiEnabled: Boolean(config.ai?.enabled),
  };
}

async function saveConfig(configPath, form) {
  const previous = await loadConfig(configPath);
  const config = normalizeConfig(form, previous);
  await mkdir(path.dirname(configPath), { recursive: true });
  const yamlText = `# Universal QE — managed by dashboard / CLI
# Secrets live in .uqe/secrets/ (never commit values)
${stringifyYaml(config)}`;
  await writeFile(configPath, yamlText, 'utf8');
  return config;
}

async function listProjectSecrets(projectRoot) {
  const dir = path.join(projectRoot, '.uqe', 'secrets');
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      try {
        const raw = await readFile(path.join(dir, entry.name), 'utf8');
        out.push({
          name: entry.name,
          bytes: Buffer.byteLength(raw.trim(), 'utf8'),
          masked: '••••••••',
        });
      } catch {
        out.push({ name: entry.name, bytes: 0, masked: '••••••••' });
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

async function writeProjectSecret(projectRoot, name, value) {
  const safe = String(name || '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safe) throw new Error('Invalid secret name');
  if (!value && value !== '') throw new Error('Secret value required');
  const dir = path.join(projectRoot, '.uqe', 'secrets');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, safe), `${String(value).trim()}\n`, 'utf8');
  await writeFile(path.join(dir, '.gitignore'), '*\n!.gitignore\n!.gitkeep\n', 'utf8');
  return safe;
}

async function deleteProjectSecret(projectRoot, name) {
  const safe = String(name || '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safe) return false;
  try {
    const { unlink } = await import('node:fs/promises');
    await unlink(path.join(projectRoot, '.uqe', 'secrets', safe));
    return true;
  } catch {
    return false;
  }
}

async function loadHistory(historyPath, limit = 40) {
  try {
    const raw = await readFile(historyPath, 'utf8');
    const records = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return records.slice(-limit).reverse();
  } catch {
    return [];
  }
}

function guessKind(fileName) {
  if (fileName.endsWith('-exchange.json')) return 'api_exchange';
  if (fileName.endsWith('-query.json')) return 'database_result';
  if (/\.(png|jpg|jpeg|webp)$/i.test(fileName)) return 'screenshot';
  if (/\.(webm|mp4)$/i.test(fileName)) return 'video';
  if (fileName.endsWith('.zip')) return 'trace';
  if (fileName.endsWith('.html')) return 'report';
  if (fileName.endsWith('.json')) return 'log';
  return 'other';
}

async function listTestCases(projectRoot) {
  const tests = [];
  const roots = [
    { dir: path.join(projectRoot, 'tests', 'nl'), kind: 'nl', exts: ['.md'] },
    { dir: path.join(projectRoot, 'tests', 'web'), kind: 'web', exts: ['.ts', '.js', '.mjs'] },
    { dir: path.join(projectRoot, 'tests', 'api'), kind: 'api', exts: ['.ts', '.js', '.mjs'] },
    { dir: path.join(projectRoot, 'tests', 'db'), kind: 'db', exts: ['.ts', '.js', '.mjs'] },
  ];

  async function walk(dir, kind, exts) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'helpers' || entry.name === 'generated') continue;
        await walk(full, kind, exts);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!exts.includes(ext)) continue;
      if (entry.name.includes('.test.') || entry.name.includes('.spec.') || ext === '.md' || kind !== 'nl') {
        const rel = path.relative(projectRoot, full).replaceAll('\\', '/');
        tests.push({
          id: `${kind}:${rel}`,
          kind,
          path: rel,
          name: entry.name.replace(/\.(md|ts|js|mjs)$/i, ''),
          group: kind.toUpperCase(),
        });
      }
    }
  }

  for (const root of roots) {
    await walk(root.dir, root.kind, root.exts);
  }

  // Always expose built-in engine smokes
  tests.unshift(
    { id: 'engine:web', kind: 'web', path: '(engine)', name: 'Web smoke (engine)', group: 'ENGINE' },
    { id: 'engine:api', kind: 'api', path: '(engine)', name: 'API smoke (engine)', group: 'ENGINE' },
    { id: 'engine:db', kind: 'db', path: '(engine)', name: 'Database smoke (engine)', group: 'ENGINE' },
    { id: 'engine:all', kind: 'all', path: '(suite)', name: 'Full suite + report', group: 'ENGINE' },
  );

  return tests;
}

function buildHistoryStats(records) {
  const byStatus = { passed: 0, failed: 0, error: 0, other: 0 };
  const byEngine = {};
  const byDay = {};
  let durationMs = 0;
  for (const r of records) {
    durationMs += Number(r.durationMs) || 0;
    const s = r.status || 'other';
    if (s === 'passed' || s === 'passed_with_healing') byStatus.passed += 1;
    else if (s === 'failed') byStatus.failed += 1;
    else if (s === 'error') byStatus.error += 1;
    else byStatus.other += 1;
    const eng = r.engineId || 'unknown';
    byEngine[eng] = (byEngine[eng] || 0) + 1;
    const day = String(r.finishedAt || '').slice(0, 10);
    if (day) {
      const b = byDay[day] || { total: 0, passed: 0, failed: 0 };
      b.total += 1;
      if (s === 'passed' || s === 'passed_with_healing') b.passed += 1;
      if (s === 'failed' || s === 'error') b.failed += 1;
      byDay[day] = b;
    }
  }
  const timeline = Object.entries(byDay)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, v]) => ({ day, ...v }));
  return {
    total: records.length,
    durationMs,
    byStatus,
    byEngine,
    timeline,
  };
}

async function walkEvidence(dir, root, out) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkEvidence(absolutePath, root, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const info = await stat(absolutePath);
    const relativePath = path.relative(root, absolutePath).replaceAll('\\', '/');
    out.push({
      relativePath,
      kind: guessKind(entry.name),
      sizeBytes: info.size,
      modifiedAt: info.mtime.toISOString(),
      url: `/api/evidence/${relativePath.split('/').map(encodeURIComponent).join('/')}`,
    });
  }
}

async function loadArtifacts(evidenceDir, limit = 60) {
  const items = [];
  await walkEvidence(evidenceDir, evidenceDir, items);
  items.sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
  return items.slice(0, limit);
}

async function loadReports(reportsDir) {
  try {
    const entries = await readdir(reportsDir);
    const jsonFiles = entries.filter((name) => name.endsWith('.json') && !name.includes('allure')).sort().reverse();
    const reports = [];
    for (const name of jsonFiles.slice(0, 30)) {
      try {
        const raw = await readFile(path.join(reportsDir, name), 'utf8');
        const data = JSON.parse(raw);
        const base = name.replace(/\.json$/, '');
        const htmlName = `${base}.html`;
        const junitName = `${base}.junit.xml`;
        reports.push({
          file: name,
          id: data.id ?? base,
          generatedAt: data.generatedAt ?? null,
          summary: data.summary ?? null,
          htmlUrl: existsSync(path.join(reportsDir, htmlName))
            ? `/api/reports/${encodeURIComponent(htmlName)}`
            : null,
          jsonUrl: `/api/reports/${encodeURIComponent(name)}`,
          junitUrl: existsSync(path.join(reportsDir, junitName))
            ? `/api/reports/${encodeURIComponent(junitName)}`
            : null,
        });
      } catch {
        // skip
      }
    }
    return reports;
  } catch {
    return [];
  }
}

async function listNlFiles(nlDir, projectRoot) {
  const out = [];
  async function walk(dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.endsWith('.md')) {
        out.push(path.relative(projectRoot, full).replaceAll('\\', '/'));
      }
    }
  }
  await walk(nlDir);
  return out.sort();
}

async function loadFlaky(historyPath, days = 30) {
  const records = await loadHistory(historyPath, 500);
  const cutoff = Date.now() - days * 86_400_000;
  const buckets = new Map();
  for (const item of records) {
    const ts = Date.parse(item.finishedAt);
    if (!Number.isFinite(ts) || ts < cutoff) continue;
    const day = new Date(ts).toISOString().slice(0, 10);
    const b = buckets.get(day) || { total: 0, failed: 0 };
    b.total += 1;
    if (item.status === 'failed' || item.status === 'error') b.failed += 1;
    buckets.set(day, b);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, v]) => ({
      day,
      total: v.total,
      failed: v.failed,
      flakyRate: v.total ? v.failed / v.total : 0,
    }));
}

function runCli(args) {
  return new Promise((resolve) => {
    const launcher = path.join(ROOT, 'scripts', 'uqe.mjs');
    const child = spawn(process.execPath, [launcher, ...args], {
      cwd: ROOT,
      env: process.env,
      shell: false,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function safeJoin(root, relativeUrlPath) {
  const decoded = decodeURIComponent(relativeUrlPath);
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const absolute = path.join(root, normalized);
  const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (absolute !== root && !absolute.startsWith(prefix)) return null;
  return absolute;
}

function streamFile(res, filePath) {
  if (!existsSync(filePath)) {
    res.writeHead(404).end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  createReadStream(filePath).pipe(res);
}

async function serveStatic(req, res) {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(PUBLIC, path.normalize(urlPath).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC) || !existsSync(filePath)) {
    res.writeHead(404).end('Not found');
    return;
  }
  streamFile(res, filePath);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { slug, root: projectRoot } = await resolveProjectRoot();
    const P = pathsFor(projectRoot);

    if (
      (req.method === 'GET' && url.pathname === '/api/health') ||
      (req.method === 'GET' && url.pathname === '/v1/health')
    ) {
      return sendJson(res, 200, {
        ok: true,
        service: 'uqe-dashboard',
        root: ROOT,
        projectSlug: slug,
        projectRoot,
        configPath: P.config,
        engines: ['playwright', 'api', 'database'],
        mode: 'unified-control-plane',
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/projects') {
      const projects = await listProjects();
      return sendJson(res, 200, { ok: true, active: slug, projects, projectRoot });
    }

    if (req.method === 'POST' && url.pathname === '/api/projects/use') {
      const body = await readBody(req);
      const next = String(body.slug || '').trim();
      const projects = await listProjects();
      if (!projects.includes(next)) {
        return sendJson(res, 404, { ok: false, message: `Unknown project: ${next}` });
      }
      await setActiveSlug(next);
      return sendJson(res, 200, { ok: true, active: next });
    }

    if (req.method === 'GET' && url.pathname === '/api/nl-files') {
      const files = await listNlFiles(P.nlDir, projectRoot);
      return sendJson(res, 200, { ok: true, files });
    }

    if (req.method === 'GET' && url.pathname === '/api/tests') {
      const tests = await listTestCases(projectRoot);
      return sendJson(res, 200, { ok: true, projectSlug: slug, tests });
    }

    if (req.method === 'GET' && url.pathname === '/api/stats') {
      const limit = Number(url.searchParams.get('limit') || 200);
      const records = await loadHistory(P.history, Number.isFinite(limit) ? limit : 200);
      return sendJson(res, 200, {
        ok: true,
        projectSlug: slug,
        stats: buildHistoryStats(records),
        latest: records.slice(0, 8),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/config') {
      const config = await loadConfig(P.config);
      const envOverride = url.searchParams.get('env');
      const viewConfig =
        envOverride && config.environments?.[envOverride]
          ? { ...config, activeEnvironment: envOverride }
          : config;
      return sendJson(res, 200, {
        form: toFormView(viewConfig),
        raw: config,
        path: P.config,
        projectSlug: slug,
        projectRoot,
      });
    }

    if (req.method === 'PUT' && url.pathname === '/api/config') {
      const body = await readBody(req);
      const saved = await saveConfig(P.config, body);
      return sendJson(res, 200, {
        ok: true,
        message: 'Configuration saved',
        form: toFormView(saved),
        path: P.config,
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/params') {
      const config = await loadConfig(P.config);
      const envName = url.searchParams.get('env') || config.activeEnvironment || 'local';
      const env = config.environments?.[envName] || {};
      const bag = {
        ...(config.parameters || {}),
        ...(env.variables || {}),
        activeEnvironment: envName,
        projectSlug: config.project?.slug || slug,
        projectName: config.project?.name || '',
      };
      if (env.baseUrl) bag.baseUrl = env.baseUrl;
      if (env.apiBaseUrl) bag.apiBaseUrl = env.apiBaseUrl;
      if (env.databaseUrl) bag.databaseUrl = env.databaseUrl;
      if (env.adminUrl) bag.adminUrl = env.adminUrl;
      for (const [k, v] of Object.entries(env.links || {})) {
        bag[`link.${k}`] = v;
      }
      return sendJson(res, 200, {
        ok: true,
        projectSlug: slug,
        environment: envName,
        environments: Object.keys(config.environments || {}),
        bag,
        credentials: env.credentials || {},
        secretNames: env.secrets || [],
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/env/use') {
      const body = await readBody(req);
      const envName = String(body.env || body.name || '').trim();
      if (!envName) return sendJson(res, 400, { ok: false, message: 'env required' });
      const config = await loadConfig(P.config);
      if (!config.environments) config.environments = {};
      if (!config.environments[envName]) {
        config.environments[envName] = emptyEnv(envName);
      }
      config.activeEnvironment = envName;
      await mkdir(path.dirname(P.config), { recursive: true });
      await writeFile(
        P.config,
        `# Universal QE — managed by dashboard / CLI
# Secrets live in .uqe/secrets/ (never commit values)
${stringifyYaml(config)}`,
        'utf8',
      );
      return sendJson(res, 200, {
        ok: true,
        activeEnvironment: envName,
        form: toFormView(config),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/secrets') {
      const secrets = await listProjectSecrets(projectRoot);
      return sendJson(res, 200, { ok: true, projectRoot, secrets });
    }

    if (req.method === 'PUT' && url.pathname === '/api/secrets') {
      const body = await readBody(req);
      const name = await writeProjectSecret(projectRoot, body.name, body.value);
      const secrets = await listProjectSecrets(projectRoot);
      return sendJson(res, 200, { ok: true, name, secrets });
    }

    if (req.method === 'DELETE' && url.pathname === '/api/secrets') {
      const body = await readBody(req);
      const name = String(body.name || url.searchParams.get('name') || '');
      const removed = await deleteProjectSecret(projectRoot, name);
      const secrets = await listProjectSecrets(projectRoot);
      return sendJson(res, removed ? 200 : 404, {
        ok: removed,
        name,
        secrets,
        message: removed ? 'Deleted' : 'Secret not found',
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/history') {
      const limit = Number(url.searchParams.get('limit') || 40);
      const records = await loadHistory(P.history, Number.isFinite(limit) ? limit : 40);
      return sendJson(res, 200, { ok: true, path: P.history, records });
    }

    if (req.method === 'GET' && url.pathname === '/api/artifacts') {
      const limit = Number(url.searchParams.get('limit') || 60);
      const artifacts = await loadArtifacts(P.evidence, Number.isFinite(limit) ? limit : 60);
      return sendJson(res, 200, { ok: true, artifacts });
    }

    if (req.method === 'GET' && url.pathname === '/api/reports') {
      const reports = await loadReports(P.reports);
      return sendJson(res, 200, { ok: true, reports });
    }

    if (req.method === 'POST' && url.pathname === '/api/reports/generate') {
      const body = await readBody(req).catch(() => ({}));
      const args = ['run', 'all'];
      if (body.mode === 'parallel') args.push('--parallel');
      if (body.workers) args.push('--workers', String(body.workers));
      if (body.headed) args.push('--headed');
      if (body.device) args.push('--device', String(body.device));
      const result = await runCli(args);
      const reports = await loadReports(P.reports);
      return sendJson(res, result.code === 0 ? 200 : 500, {
        ok: result.code === 0,
        code: result.code,
        stdout: result.stdout,
        stderr: result.stderr,
        reports,
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/flaky') {
      const days = Number(url.searchParams.get('days') || 30);
      const trend = await loadFlaky(P.history, Number.isFinite(days) ? days : 30);
      return sendJson(res, 200, { ok: true, days, trend });
    }

    if (req.method === 'GET' && url.pathname === '/api/timeline/latest') {
      const timeline = path.join(P.timelines, 'latest.html');
      if (!existsSync(timeline)) return sendJson(res, 404, { ok: false, message: 'No timeline yet' });
      return streamFile(res, timeline);
    }

    if (req.method === 'POST' && url.pathname === '/api/lint') {
      const body = await readBody(req);
      const target = body.target === 'secrets' ? 'secrets' : 'nl';
      const args = ['lint', target];
      if (body.file) args.push(String(body.file));
      const result = await runCli(args);
      return sendJson(res, result.code === 0 ? 200 : 400, {
        ok: result.code === 0,
        code: result.code,
        stdout: result.stdout,
        stderr: result.stderr,
      });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/reports/')) {
      const rel = url.pathname.slice('/api/reports/'.length);
      const filePath = safeJoin(P.reports, rel);
      if (!filePath) return sendJson(res, 400, { ok: false, message: 'Invalid path' });
      return streamFile(res, filePath);
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/evidence/')) {
      const rel = url.pathname.slice('/api/evidence/'.length);
      const filePath = safeJoin(P.evidence, rel);
      if (!filePath) return sendJson(res, 400, { ok: false, message: 'Invalid path' });
      return streamFile(res, filePath);
    }

    if (req.method === 'POST' && url.pathname === '/api/run') {
      const body = await readBody(req);
      const headed = Boolean(body.headed);
      const tag = body.tag ? String(body.tag) : '';
      const device = body.device ? String(body.device) : '';
      const nlFile = body.nlFile ? String(body.nlFile) : 'tests/nl/home-smoke.md';
      const apiPath = body.path ? String(body.path) : '';
      const query = body.query ? String(body.query) : '';
      const visual = body.visual ? String(body.visual) : '';
      const shard = body.shard ? String(body.shard) : '';
      const trace = Boolean(body.trace);
      const mode = body.mode === 'parallel' ? 'parallel' : 'normal';
      const workers = Math.max(1, Math.min(8, Number(body.workers) || (mode === 'parallel' ? 4 : 1)));
      const video = body.video !== false;
      const selected = Array.isArray(body.tests) ? body.tests : null;

      if (body.config && typeof body.config === 'object') {
        body.config.workers = workers;
        if (device) body.config.device = device;
        body.config.headless = !headed;
        body.config.video = video;
        body.config.trace = trace || body.config.trace;
        await saveConfig(P.config, body.config);
      }

      function withCommon(args) {
        if (headed) args.push('--headed');
        if (device) args.push('--device', device);
        if (trace) args.push('--trace');
        if (video) args.push('--video');
        if (shard) args.push('--shard', shard);
        if (mode === 'parallel') args.push('--workers', String(workers));
        return args;
      }

      // Run an explicit selection of test cases sequentially (or parallel groups later)
      if (selected && selected.length > 0) {
        const chunks = [];
        let code = 0;
        for (const test of selected) {
          let args;
          if (test.kind === 'nl') {
            args = withCommon(['run', 'nl', test.path || nlFile]);
            if (tag) args.push('--tag', tag);
          } else if (test.kind === 'api' && test.path === '(engine)') {
            args = withCommon(['run', 'api', ...(apiPath ? ['--path', apiPath] : [])]);
          } else if (test.kind === 'db' && test.path === '(engine)') {
            args = withCommon(['run', 'db', ...(query ? ['--query', query] : [])]);
          } else if (test.kind === 'web' && test.path === '(engine)') {
            args = withCommon(['run', 'web', ...(visual ? ['--visual', visual] : [])]);
          } else if (test.kind === 'all') {
            args = withCommon(['run', 'all']);
            if (mode === 'parallel') args.push('--parallel');
          } else if (test.kind === 'nl' || String(test.path || '').endsWith('.md')) {
            args = withCommon(['run', 'nl', test.path]);
          } else if (test.kind === 'api') {
            args = withCommon(['run', 'api']);
          } else if (test.kind === 'db') {
            args = withCommon(['run', 'db']);
          } else {
            args = withCommon(['run', 'web']);
          }
          const result = await runCli(args);
          chunks.push({
            test,
            code: result.code,
            ok: result.code === 0,
            stdout: result.stdout,
            stderr: result.stderr,
            args,
          });
          if (result.code !== 0) code = result.code;
        }
        const stdout = chunks
          .map(
            (c) =>
              `\n── ${c.test.name || c.test.id} ──\n${c.stdout || ''}${c.stderr ? `\n${c.stderr}` : ''}`,
          )
          .join('\n');
        return sendJson(res, code === 0 ? 200 : 500, {
          ok: code === 0,
          code,
          target: 'selected',
          headed,
          mode,
          workers,
          video,
          results: chunks.map((c) => ({
            id: c.test.id,
            name: c.test.name,
            kind: c.test.kind,
            ok: c.ok,
            code: c.code,
          })),
          args: chunks.flatMap((c) => c.args),
          stdout,
          stderr: '',
        });
      }

      let args;
      const target = body.target || 'web';
      if (target === 'nl') {
        args = ['run', 'nl', nlFile];
        if (tag) args.push('--tag', tag);
      } else if (target === 'api') {
        args = ['run', 'api', ...(apiPath ? ['--path', apiPath] : [])];
      } else if (target === 'db' || target === 'database') {
        args = ['run', 'db', ...(query ? ['--query', query] : [])];
      } else if (target === 'all' || target === 'suite') {
        args = ['run', 'all'];
        if (mode === 'parallel') args.push('--parallel');
      } else {
        args = ['run', 'web'];
        if (visual) args.push('--visual', visual);
      }

      withCommon(args);

      const result = await runCli(args);
      return sendJson(res, result.code === 0 ? 200 : 500, {
        ok: result.code === 0,
        code: result.code,
        target,
        headed,
        mode,
        workers,
        video,
        args,
        stdout: result.stdout,
        stderr: result.stderr,
      });
    }

    return serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

server.listen(PORT, () => {
  process.stdout.write(`Universal QE control plane\n`);
  process.stdout.write(`  UI + API: http://127.0.0.1:${PORT}\n`);
  process.stdout.write(`  Root:     ${ROOT}\n`);
});

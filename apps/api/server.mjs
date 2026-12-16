#!/usr/bin/env node
/**
 * Local Universal QE control-plane API (file-backed, bearer token auth).
 * Port default: 4174
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir, access } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const UQE = path.join(ROOT, '.uqe');
const STORE = path.join(UQE, 'store');
const SECRETS = path.join(UQE, 'secrets');
const HISTORY = path.join(UQE, 'history', 'executions.jsonl');
const REPORTS = path.join(UQE, 'reports');
const EVIDENCE = path.join(UQE, 'evidence');
const AUDIT = path.join(UQE, 'audit', 'audit.jsonl');
const PORT = Number(process.env.UQE_API_PORT ?? 4174);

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

async function appendAudit(action, resource, actor, details) {
  await mkdir(path.dirname(AUDIT), { recursive: true });
  const line = JSON.stringify({
    at: new Date().toISOString(),
    action,
    resource,
    actor,
    ...(details ? { details } : {}),
  });
  await writeFile(AUDIT, `${line}\n`, { flag: 'a' });
}

function assertInside(root, relative) {
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(root, relative);
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolved !== resolvedRoot && !resolved.startsWith(prefix)) {
    throw new Error('Path escapes allowed root');
  }
  return resolved;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function ensureStore() {
  await mkdir(STORE, { recursive: true });
  await mkdir(SECRETS, { recursive: true });
  const orgsFile = path.join(STORE, 'orgs.json');
  const projectsFile = path.join(STORE, 'projects.json');
  const rbacFile = path.join(STORE, 'rbac.json');
  if (!existsSync(orgsFile)) {
    await writeJson(orgsFile, {
      orgs: [{ id: 'org_local', name: 'Local Org', createdAt: new Date().toISOString() }],
    });
  }
  if (!existsSync(projectsFile)) {
    await writeJson(projectsFile, {
      projects: [
        {
          id: 'proj_local',
          orgId: 'org_local',
          name: 'Local Project',
          slug: 'local',
          createdAt: new Date().toISOString(),
        },
      ],
    });
  }
  if (!existsSync(rbacFile)) {
    await writeJson(rbacFile, {
      tokens: {
        // populated at runtime from env/file; role defaults
      },
      defaultRole: 'admin',
    });
  }
}

async function resolveToken() {
  if (process.env.UQE_API_TOKEN?.trim()) return process.env.UQE_API_TOKEN.trim();
  try {
    return (await readFile(path.join(SECRETS, 'api-token'), 'utf8')).trim();
  } catch {
    return undefined;
  }
}

async function ensureBootstrapToken() {
  const existing = await resolveToken();
  if (existing) return existing;
  await mkdir(SECRETS, { recursive: true });
  const token = `uqe_${randomUUID().replaceAll('-', '')}`;
  await writeFile(path.join(SECRETS, 'api-token'), `${token}\n`, 'utf8');
  await appendAudit('secret.write', 'api-token', 'bootstrap');
  return token;
}

async function authenticate(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return { ok: false, status: 401, message: 'Missing Bearer token' };
  const presented = match[1].trim();
  const expected = await resolveToken();
  if (!expected || presented !== expected) {
    return { ok: false, status: 401, message: 'Invalid token' };
  }
  const rbac = await readJson(path.join(STORE, 'rbac.json'), { tokens: {}, defaultRole: 'admin' });
  const role = rbac.tokens?.[presented]?.role || rbac.defaultRole || 'admin';
  return { ok: true, role, actor: 'token' };
}

function requireRole(auth, allowed) {
  if (!allowed.includes(auth.role)) {
    return { ok: false, status: 403, message: `Role '${auth.role}' not allowed` };
  }
  return { ok: true };
}

async function loadHistory(limit = 50) {
  try {
    const raw = await readFile(HISTORY, 'utf8');
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .slice(-limit)
      .reverse();
  } catch {
    return [];
  }
}

function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'uqe.mjs'), ...args], {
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
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function streamFile(res, filePath) {
  if (!existsSync(filePath)) {
    res.writeHead(404).end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  createReadStream(filePath).pipe(res);
}

await ensureStore();
const bootToken = await ensureBootstrapToken();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/v1/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'uqe-api',
        root: ROOT,
        auth: 'bearer',
      });
    }

    const auth = await authenticate(req);
    if (!auth.ok) return sendJson(res, auth.status, { ok: false, message: auth.message });

    if (req.method === 'GET' && url.pathname === '/v1/me') {
      return sendJson(res, 200, { ok: true, role: auth.role });
    }

    if (req.method === 'GET' && url.pathname === '/v1/engines') {
      return sendJson(res, 200, {
        ok: true,
        engines: [
          { id: 'playwright', platform: 'web' },
          { id: 'api', platform: 'api' },
          { id: 'database', platform: 'database' },
        ],
      });
    }

    if (req.method === 'GET' && url.pathname === '/v1/orgs') {
      const data = await readJson(path.join(STORE, 'orgs.json'), { orgs: [] });
      return sendJson(res, 200, { ok: true, ...data });
    }

    if (req.method === 'POST' && url.pathname === '/v1/orgs') {
      const gate = requireRole(auth, ['admin']);
      if (!gate.ok) return sendJson(res, gate.status, { ok: false, message: gate.message });
      const body = await readBody(req);
      const data = await readJson(path.join(STORE, 'orgs.json'), { orgs: [] });
      const org = {
        id: `org_${randomUUID().slice(0, 8)}`,
        name: String(body.name || 'Org'),
        createdAt: new Date().toISOString(),
      };
      data.orgs.push(org);
      await writeJson(path.join(STORE, 'orgs.json'), data);
      await appendAudit('org.create', org.id, auth.actor, { name: org.name });
      return sendJson(res, 201, { ok: true, org });
    }

    if (req.method === 'GET' && url.pathname === '/v1/projects') {
      const data = await readJson(path.join(STORE, 'projects.json'), { projects: [] });
      return sendJson(res, 200, { ok: true, ...data });
    }

    if (req.method === 'POST' && url.pathname === '/v1/projects') {
      const gate = requireRole(auth, ['admin']);
      if (!gate.ok) return sendJson(res, gate.status, { ok: false, message: gate.message });
      const body = await readBody(req);
      const data = await readJson(path.join(STORE, 'projects.json'), { projects: [] });
      const project = {
        id: `proj_${randomUUID().slice(0, 8)}`,
        orgId: String(body.orgId || 'org_local'),
        name: String(body.name || 'Project'),
        slug: String(body.slug || 'project'),
        createdAt: new Date().toISOString(),
      };
      data.projects.push(project);
      await writeJson(path.join(STORE, 'projects.json'), data);
      await appendAudit('project.create', project.id, auth.actor, { name: project.name });
      return sendJson(res, 201, { ok: true, project });
    }

    if (req.method === 'GET' && url.pathname === '/v1/executions') {
      const limit = Number(url.searchParams.get('limit') || 50);
      const records = await loadHistory(Number.isFinite(limit) ? limit : 50);
      return sendJson(res, 200, { ok: true, records });
    }

    if (req.method === 'POST' && url.pathname === '/v1/executions/run') {
      const gate = requireRole(auth, ['admin']);
      if (!gate.ok) return sendJson(res, gate.status, { ok: false, message: gate.message });
      const body = await readBody(req);
      const target =
        body.target === 'api'
          ? 'api'
          : body.target === 'db' || body.target === 'database'
            ? 'db'
            : body.target === 'all' || body.target === 'suite'
              ? 'all'
              : 'web';
      const args =
        target === 'api'
          ? ['run', 'api']
          : target === 'db'
            ? ['run', 'db']
            : target === 'all'
              ? ['run', 'all']
              : ['run'];
      await appendAudit('execution.run', target, auth.actor);
      const result = await runCli(args);
      return sendJson(res, result.code === 0 ? 200 : 500, {
        ok: result.code === 0,
        code: result.code,
        target,
        stdout: result.stdout,
        stderr: result.stderr,
      });
    }

    if (req.method === 'GET' && url.pathname === '/v1/reports') {
      try {
        const files = (await readdir(REPORTS))
          .filter((f) => f.endsWith('.json') || f.endsWith('.html') || f.endsWith('.xml'))
          .sort()
          .reverse();
        return sendJson(res, 200, { ok: true, files });
      } catch {
        return sendJson(res, 200, { ok: true, files: [] });
      }
    }

    if (req.method === 'GET' && url.pathname.startsWith('/v1/reports/')) {
      const rel = decodeURIComponent(url.pathname.slice('/v1/reports/'.length));
      const filePath = assertInside(REPORTS, rel);
      return streamFile(res, filePath);
    }

    if (req.method === 'GET' && url.pathname.startsWith('/v1/artifacts/')) {
      const rel = decodeURIComponent(url.pathname.slice('/v1/artifacts/'.length));
      const filePath = assertInside(EVIDENCE, rel);
      return streamFile(res, filePath);
    }

    return sendJson(res, 404, { ok: false, message: 'Not found' });
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

server.listen(PORT, () => {
  process.stdout.write(`Universal QE API\n`);
  process.stdout.write(`  URL:   http://127.0.0.1:${PORT}\n`);
  process.stdout.write(`  Auth:  Bearer token (UQE_API_TOKEN or .uqe/secrets/api-token)\n`);
  process.stdout.write(`  Token: ${bootToken.slice(0, 8)}… (stored under .uqe/secrets/api-token)\n`);
  process.stdout.write(`  Root:  ${ROOT}\n`);
});

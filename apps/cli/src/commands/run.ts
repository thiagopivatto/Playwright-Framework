import {
  getActiveBaseUrl,
  getPlaywrightEngineConfig,
  loadProjectConfig,
  projectConfigExists,
} from '@uqe/configuration';
import {
  applyNlDataRow,
  classifyFailure,
  createCoreServices,
  evaluatePolicy,
  isQuarantined,
  loadQuarantine,
  nlDocumentMatchesTags,
  parseNlDocument,
  readExecutionHistory,
  writeSuiteReport,
  type NlAction,
} from '@uqe/core';
import {
  notifyWebhook,
  writeAllureResults,
  writeJunitReport,
  writeOtlpFile,
} from '@uqe/integrations';
import { appendAudit } from '@uqe/security';
import { createId } from '@uqe/shared';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

function parseTags(argv: string[]): string[] {
  const multi = getFlag(argv, 'tag');
  const tags: string[] = [];
  if (multi) tags.push(...multi.split(',').map((t) => t.trim()).filter(Boolean));
  // support repeated --tag via raw scan
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--tag' && argv[i + 1]) tags.push(argv[i + 1]!);
  }
  return [...new Set(tags.map((t) => t.replace(/^@/, '').toLowerCase()))];
}

function parseShard(argv: string[]): { index: number; total: number } | undefined {
  const raw = getFlag(argv, 'shard');
  if (!raw) return undefined;
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(raw);
  if (!m) return undefined;
  const index = Number(m[1]);
  const total = Number(m[2]);
  if (!Number.isFinite(index) || !Number.isFinite(total) || total < 1 || index < 1 || index > total) {
    return undefined;
  }
  return { index, total };
}

function applyEngineCommon(
  engineConfig: Record<string, unknown>,
  config: {
    activeEnvironment: string;
    auth?: { storageState?: string | undefined };
    engines: Record<string, Record<string, unknown>>;
  },
  argv: string[],
  projectRoot: string,
): string | undefined {
  const device = getFlag(argv, 'device');
  if (device) engineConfig['device'] = device;
  const storageFromAuth = config.auth?.storageState;
  const storage =
    getFlag(argv, 'storage-state') ??
    (typeof storageFromAuth === 'string' ? storageFromAuth : undefined) ??
    (typeof config.engines['playwright']?.['storageState'] === 'string'
      ? String(config.engines['playwright']!['storageState'])
      : undefined);
  if (storage) {
    engineConfig['storageState'] = path.isAbsolute(storage)
      ? storage
      : path.join(projectRoot, storage);
  }
  if (hasFlag(argv, 'trace')) engineConfig['trace'] = true;
  if (hasFlag(argv, 'video')) engineConfig['video'] = true;
  if (hasFlag(argv, 'no-video')) engineConfig['video'] = false;
  const violations = evaluatePolicy(config as never, {
    headed: hasFlag(argv, 'headed'),
    allowWrite: hasFlag(argv, 'allow-write'),
    environment: config.activeEnvironment,
  });
  if (violations.length > 0) {
    return violations.map((v) => v.message).join('; ');
  }
  return undefined;
}

async function ensureProject() {
  const projectRoot = await activeProjectRoot();
  const exists = await projectConfigExists(projectRoot);
  if (!exists) {
    printErr('No project found. Run:');
    printErr('  npm run uqe -- project create --name "My App" --url https://example.com');
    return undefined;
  }
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return undefined;
  }
  return { config: loaded.value.config, projectRoot };
}

export async function cmdRunWeb(argv: string[]): Promise<number> {
  const ctx = await ensureProject();
  if (!ctx) return 1;
  const { config, projectRoot } = ctx;

  const urlOverride = getFlag(argv, 'url');
  const baseUrl = urlOverride ?? getActiveBaseUrl(config);
  if (!baseUrl) {
    printErr('Web URL is not configured.');
    printErr('Use: npm run uqe -- config set --url https://your-site.com');
    return 1;
  }

  const engineConfig = getPlaywrightEngineConfig(config);
  if (hasFlag(argv, 'headed')) engineConfig['headless'] = false;
  if (hasFlag(argv, 'headless')) engineConfig['headless'] = true;
  engineConfig['baseUrl'] = baseUrl;
  engineConfig['screenshotOnFinish'] = engineConfig['screenshotOnFinish'] ?? true;
  const policyError = applyEngineCommon(engineConfig, config, argv, projectRoot);
  if (policyError) {
    printErr(policyError);
    return 1;
  }

  if (config.quarantine?.enabled) {
    const q = await loadQuarantine(projectRoot);
    if (isQuarantined(q, 'web-smoke')) {
      println('SKIP quarantined: web-smoke');
      return 0;
    }
  }

  // Lazy-load Playwright engine only when needed (saves RAM on API/DB-only runs)
  const { createPlaywrightWebEngine } = await import('@uqe/engine-web-playwright');
  const core = createCoreServices();
  const registered = core.engines.register(createPlaywrightWebEngine());
  if (!registered.ok) {
    printErr(registered.error.message);
    return 1;
  }

  const appName = config.project.application ?? config.project.name ?? 'app';
  println(`Running web smoke against: ${baseUrl}`);
  println(`Application: ${appName}`);
  println(`Project: ${projectRoot}`);
  if (engineConfig['device']) println(`Device: ${String(engineConfig['device'])}`);
  println('');

  const visualName = getFlag(argv, 'visual');
  const outcome = await core.executor.execute({
    selection: { engineId: 'playwright' },
    session: {
      organizationId: 'local',
      projectId: config.project.slug ?? 'local-project',
      environmentId: config.activeEnvironment,
      workingDirectory: projectRoot,
      config: engineConfig,
    },
    test: {
      testId: visualName ? `visual-${visualName}` : 'web-smoke',
      name: visualName ? `Visual — ${visualName}` : `Web smoke — ${appName}`,
      sourcePath: 'tests/web/smoke.ts',
      tags: visualName ? ['visual', 'web'] : ['smoke', 'web'],
      timeoutMs: config.execution.timeoutMs,
      metadata: {
        url: baseUrl,
        ...(visualName
          ? {
              visualName,
              ...(hasFlag(argv, 'update-baseline') ? { updateBaseline: 'true' } : {}),
            }
          : {}),
      },
    },
    retry: {
      maxRetries: config.execution.retries,
      flakyOnly: config.execution.retryFlakyOnly,
    },
  });

  return printOutcome(outcome);
}

export async function cmdRunApi(argv: string[]): Promise<number> {
  const ctx = await ensureProject();
  if (!ctx) return 1;
  const { config, projectRoot } = ctx;

  const apiOverride = getFlag(argv, 'api-url');
  const apiBaseUrl =
    apiOverride ?? config.environments[config.activeEnvironment]?.apiBaseUrl;
  if (!apiBaseUrl) {
    printErr('API URL is not configured.');
    printErr('Use: npm run uqe -- config set --api-url https://api.your-site.com');
    return 1;
  }

  const apiEngineConfig = {
    ...(config.engines['api'] ?? {}),
    baseUrl: apiBaseUrl,
  };

  const { createApiEngine } = await import('@uqe/engine-api');
  const core = createCoreServices();
  const registered = core.engines.register(createApiEngine());
  if (!registered.ok) {
    printErr(registered.error.message);
    return 1;
  }

  const requestPath = getFlag(argv, 'path') ?? '/get';
  const method = (getFlag(argv, 'method') ?? 'GET').toUpperCase();

  println(`Running API smoke against: ${apiBaseUrl}${requestPath}`);
  println(`Method: ${method}`);
  println('');

  const outcome = await core.executor.execute({
    selection: { engineId: 'api' },
    session: {
      organizationId: 'local',
      projectId: config.project.slug ?? 'local-project',
      environmentId: config.activeEnvironment,
      workingDirectory: projectRoot,
      config: apiEngineConfig,
    },
    test: {
      testId: 'api-smoke',
      name: `API smoke — ${method} ${requestPath}`,
      sourcePath: 'tests/api/smoke.ts',
      tags: ['smoke', 'api'],
      timeoutMs: config.execution.timeoutMs,
      metadata: {
        method,
        path: requestPath,
        expectStatus: getFlag(argv, 'expect-status') ?? '200',
      },
    },
  });

  return printOutcome(outcome);
}

export async function cmdRunDb(argv: string[]): Promise<number> {
  const ctx = await ensureProject();
  if (!ctx) return 1;
  const { config, projectRoot } = ctx;

  const env = config.environments[config.activeEnvironment];
  const dbConfig = {
    ...(config.engines['database'] ?? {}),
  } as Record<string, unknown>;

  const dbUrl = getFlag(argv, 'db-url') ?? env?.databaseUrl;
  const dbFile = getFlag(argv, 'db-file');
  const query = getFlag(argv, 'query') ?? 'SELECT 1 AS ok';

  if (typeof dbUrl === 'string' && dbUrl.length > 0) {
    dbConfig['connectionString'] = dbUrl;
    dbConfig['driver'] = 'postgres';
  } else if (dbFile) {
    dbConfig['driver'] = 'sqlite';
    dbConfig['database'] = dbFile;
  } else {
    dbConfig['driver'] = dbConfig['driver'] ?? 'sqlite';
    dbConfig['database'] = dbConfig['database'] ?? '.uqe/data/local.db';
  }

  if (hasFlag(argv, 'allow-write')) {
    dbConfig['allowWrite'] = true;
  }

  const { createDatabaseEngine } = await import('@uqe/engine-database');
  const core = createCoreServices();
  const registered = core.engines.register(createDatabaseEngine());
  if (!registered.ok) {
    printErr(registered.error.message);
    return 1;
  }

  const driver = typeof dbConfig['driver'] === 'string' ? dbConfig['driver'] : 'sqlite';
  const targetLabel =
    typeof dbConfig['connectionString'] === 'string'
      ? 'postgres'
      : String(dbConfig['database'] ?? 'sqlite');

  println(`Running database smoke (${driver}): ${targetLabel}`);
  println(`Query: ${query}`);
  println('');

  const outcome = await core.executor.execute({
    selection: { engineId: 'database' },
    session: {
      organizationId: 'local',
      projectId: config.project.slug ?? 'local-project',
      environmentId: config.activeEnvironment,
      workingDirectory: projectRoot,
      config: dbConfig,
    },
    test: {
      testId: 'db-smoke',
      name: `DB smoke — ${query}`,
      sourcePath: 'tests/db/smoke.test.ts',
      tags: ['smoke', 'db'],
      timeoutMs: config.execution.timeoutMs,
      metadata: {
        query,
        expectMinRows: getFlag(argv, 'expect-min-rows') ?? '1',
      },
    },
  });

  return printOutcome(outcome);
}

function nlActionToMeta(action: NlAction): Record<string, string> {
  switch (action.kind) {
    case 'open':
      return { kind: 'open', path: action.path };
    case 'click':
      return { kind: 'click', text: action.text };
    case 'fill':
      return { kind: 'fill', field: action.field, value: action.value };
    case 'select':
      return { kind: 'select', field: action.field, value: action.value };
    case 'hover':
      return { kind: 'hover', text: action.text };
    case 'scroll':
      return { kind: 'scroll', direction: action.direction };
    case 'wait':
      return {
        kind: 'wait',
        ...(action.ms != null ? { ms: String(action.ms) } : {}),
        ...(action.text ? { text: action.text } : {}),
      };
    case 'press':
      return { kind: 'press', key: action.key };
    case 'upload':
      return { kind: 'upload', field: action.field, file: action.file };
    case 'within_iframe':
      return { kind: 'within_iframe', name: action.name };
    case 'expect_url':
      return { kind: 'expect_url', contains: action.contains };
    case 'expect_title':
      return { kind: 'expect_title', contains: action.contains };
    case 'expect_text':
      return { kind: 'expect_text', text: action.text };
    case 'expect_accessible':
      return { kind: 'expect_accessible' };
    case 'unknown':
      return { kind: 'unknown', raw: action.raw };
    default:
      return { kind: 'unknown', raw: JSON.stringify(action) };
  }
}

const WEB_KINDS = new Set([
  'open',
  'click',
  'fill',
  'select',
  'hover',
  'scroll',
  'wait',
  'press',
  'upload',
  'within_iframe',
  'expect_url',
  'expect_title',
  'expect_text',
  'expect_accessible',
  'unknown',
]);

export async function cmdRunNl(argv: string[]): Promise<number> {
  const ctx = await ensureProject();
  if (!ctx) return 1;
  const { config, projectRoot } = ctx;
  const fileArg = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'tests/nl/home-smoke.md';
  const filePath = path.isAbsolute(fileArg) ? fileArg : path.join(projectRoot, fileArg);
  const requiredTags = parseTags(argv);

  let markdown: string;
  try {
    markdown = await readFile(filePath, 'utf8');
  } catch {
    printErr(`NL file not found: ${filePath}`);
    return 1;
  }

  const doc = parseNlDocument(markdown);
  if (!nlDocumentMatchesTags(doc, requiredTags)) {
    println(
      `SKIP ${path.relative(projectRoot, filePath)} (tags ${doc.tags.join(',') || 'none'} ≠ ${requiredTags.join(',')})`,
    );
    return 0;
  }

  if (config.quarantine?.enabled) {
    const q = await loadQuarantine(projectRoot);
    if (isQuarantined(q, `nl:${path.basename(filePath)}`)) {
      println(`SKIP quarantined: ${path.basename(filePath)}`);
      return 0;
    }
  }

  const rows = doc.dataRows.length > 0 ? doc.dataRows : [{}];
  let code = 0;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]!;
    const actions = applyNlDataRow(doc.actions, row);
    const webActions = actions.filter((a) => WEB_KINDS.has(a.kind));
    const apiActions = actions.filter((a) => a.kind === 'api_get' || a.kind === 'api_post');
    const dbActions = actions.filter((a) => a.kind === 'db_query');
    const gqlActions = actions.filter((a) => a.kind === 'graphql');

    println(
      `NL run: ${path.relative(projectRoot, filePath)} (${actions.length} steps${rows.length > 1 ? `, row ${rowIndex + 1}/${rows.length}` : ''})`,
    );
    println('Mode: instant step runner (no AI)');
    if (doc.tags.length) println(`Tags: ${doc.tags.map((t) => `@${t}`).join(' ')}`);
    println('');

    if (webActions.length > 0) {
      const baseUrl = getActiveBaseUrl(config);
      if (!baseUrl) {
        printErr('Web URL required for browser NL steps');
        return 1;
      }
      const { createPlaywrightWebEngine } = await import('@uqe/engine-web-playwright');
      const engineConfig = getPlaywrightEngineConfig(config);
      engineConfig['baseUrl'] = baseUrl;
      engineConfig['stepTimeoutMs'] = config.execution.stepTimeoutMs;
      if (hasFlag(argv, 'headed')) engineConfig['headless'] = false;
      const policyError = applyEngineCommon(engineConfig, config, argv, projectRoot);
      if (policyError) {
        printErr(policyError);
        return 1;
      }
      const core = createCoreServices();
      core.engines.register(createPlaywrightWebEngine());
      const outcome = await core.executor.execute({
        selection: { engineId: 'playwright' },
        session: {
          organizationId: 'local',
          projectId: config.project.slug ?? 'local-project',
          environmentId: config.activeEnvironment,
          workingDirectory: projectRoot,
          config: engineConfig,
        },
        test: {
          testId: `nl-web${rows.length > 1 ? `-r${rowIndex + 1}` : ''}`,
          name: `NL — ${path.basename(filePath)}${rows.length > 1 ? ` [${rowIndex + 1}]` : ''}`,
          sourcePath: path.relative(projectRoot, filePath),
          tags: ['nl', 'web', ...doc.tags],
          timeoutMs: config.execution.timeoutMs,
          metadata: {
            nlSteps: JSON.stringify(webActions.map(nlActionToMeta)),
          },
        },
        retry: {
          maxRetries: config.execution.retries,
          flakyOnly: config.execution.retryFlakyOnly,
        },
      });
      code = printOutcome(outcome) || code;
      if (config.execution.failFast && code !== 0) return code;
    }

    for (const action of apiActions) {
      if (action.kind === 'api_get') {
        const apiCode = await cmdRunApi([
          '--path',
          action.path,
          ...(action.status ? ['--expect-status', String(action.status)] : []),
        ]);
        if (apiCode !== 0) code = apiCode;
      } else if (action.kind === 'api_post') {
        const apiCode = await cmdRunApi([
          '--method',
          'POST',
          '--path',
          action.path,
          ...(action.status ? ['--expect-status', String(action.status)] : []),
        ]);
        if (apiCode !== 0) code = apiCode;
      }
      if (config.execution.failFast && code !== 0) return code;
    }

    for (const action of dbActions) {
      if (action.kind !== 'db_query') continue;
      const dbCode = await cmdRunDb(['--query', action.sql]);
      if (dbCode !== 0) code = dbCode;
      if (config.execution.failFast && code !== 0) return code;
    }

    for (const action of gqlActions) {
      if (action.kind !== 'graphql') continue;
      const { cmdGraphql } = await import('./graphql.js');
      const gqlCode = await cmdGraphql(['--query', action.query]);
      if (gqlCode !== 0) code = gqlCode;
      if (config.execution.failFast && code !== 0) return code;
    }
  }

  return code;
}

export async function cmdRunAll(argv: string[]): Promise<number> {
  const ctx = await ensureProject();
  const projectRoot = ctx?.projectRoot ?? (await activeProjectRoot());
  const parallel = hasFlag(argv, 'parallel');
  const workersFlag = getFlag(argv, 'workers');
  if (workersFlag && ctx) {
    const workers = Math.max(1, Math.min(8, Number(workersFlag) || 1));
    ctx.config.execution = { ...ctx.config.execution, workers };
  }

  const codes: number[] = [];
  if (parallel) {
    println('Running suite in parallel: web ∥ api ∥ database\n');
    const [web, api, db] = await Promise.all([
      cmdRunWeb(argv),
      cmdRunApi(argv),
      cmdRunDb(argv),
    ]);
    codes.push(web, api, db);
  } else {
    println('Running suite: web → api → database\n');
    codes.push(await cmdRunWeb(argv));
    println('');
    codes.push(await cmdRunApi(argv));
    println('');
    codes.push(await cmdRunDb(argv));
  }

  const recent = await readExecutionHistory(projectRoot, 3);
  const chronological = [...recent].reverse();
  const suiteId = `suite-${createId()}`;
  try {
    const written = await writeSuiteReport(projectRoot, chronological, suiteId);
    println('');
    println('Suite report');
    println('────────────');
    println(
      `Summary: ${written.report.summary.passed} passed / ${written.report.summary.failed} failed / ${written.report.summary.error} error`,
    );
    println(`JSON: ${written.jsonPath}`);
    println(`HTML: ${written.htmlPath}`);

    const junitPath = await writeJunitReport(projectRoot, written.report);
    println(`JUnit: ${junitPath}`);

    const formats = ctx?.config.reporting.formats ?? ['json'];
    if (formats.includes('allure')) {
      const allureDir = await writeAllureResults(projectRoot, written.report);
      println(`Allure: ${allureDir}`);
    }
    if (formats.includes('otlp')) {
      const otlpFile = await writeOtlpFile(projectRoot, written.report);
      println(`OTLP: ${otlpFile}`);
    }

    const hook = await notifyWebhook(written.report);
    println(`Webhook: ${hook.message}`);

    await appendAudit(projectRoot, {
      action: 'suite.complete',
      resource: suiteId,
      actor: 'cli',
      details: {
        total: written.report.summary.total,
        passed: written.report.summary.passed,
        failed: written.report.summary.failed,
        error: written.report.summary.error,
        durationMs: written.report.summary.durationMs,
      },
    });
  } catch (cause) {
    printErr(`Failed to write suite report: ${cause instanceof Error ? cause.message : String(cause)}`);
  }

  return codes.every((code) => code === 0) ? 0 : 1;
}

export async function cmdRun(argv: string[]): Promise<number> {
  const shard = parseShard(argv);
  if (shard && shard.total > 1) {
    // Deterministic shard gate for CI: skip when hash(project+target) not in this shard
    const key = `${argv.join('|')}`;
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) hash = (hash + key.charCodeAt(i) * (i + 1)) % 997;
    const bucket = (hash % shard.total) + 1;
    if (bucket !== shard.index) {
      println(`SKIP shard ${shard.index}/${shard.total} (this work maps to ${bucket}/${shard.total})`);
      return 0;
    }
    println(`Shard ${shard.index}/${shard.total}`);
  }

  const target = argv[0];
  if (target === 'api') {
    return cmdRunApi(argv.slice(1));
  }
  if (target === 'db' || target === 'database') {
    return cmdRunDb(argv.slice(1));
  }
  if (target === 'nl') {
    return cmdRunNl(argv.slice(1));
  }
  if (target === 'all' || target === 'suite') {
    return cmdRunAll(argv.slice(1));
  }
  if (target === 'web' || target === 'smoke' || !target || target.startsWith('--')) {
    const args = target === 'web' || target === 'smoke' ? argv.slice(1) : argv;
    if (target === 'smoke') {
      return cmdRunWeb(['--url', 'https://example.com/', ...args]);
    }
    return cmdRunWeb(args);
  }
  printErr(`Unknown run target: ${target}`);
  printErr(
    'Use: uqe run | uqe run web | uqe run api | uqe run db | uqe run nl <file.md> | uqe run all',
  );
  return 2;
}

function printOutcome(
  outcome: Awaited<ReturnType<ReturnType<typeof createCoreServices>['executor']['execute']>>,
): number {
  if (!outcome.ok) {
    printErr(outcome.error.message);
    return 1;
  }

  const { result, executionId, attempts, failureClass } = outcome.value;
  println(`Result:   ${result.status}`);
  println(`ID:       ${executionId}`);
  println(`Duration: ${result.durationMs} ms`);
  if (attempts > 1) println(`Attempts: ${attempts}`);
  const classification = failureClass ?? classifyFailure(result).class;
  if (result.status !== 'passed' && result.status !== 'passed_with_healing') {
    println(`Class:    ${classification}`);
  }
  if (result.metadata['timelineHtml']) {
    println(`Timeline: ${result.metadata['timelineHtml']}`);
  }
  println(`Evidence: ${result.evidence.length} file(s)`);
  for (const item of result.evidence) {
    println(`  - ${item.kind}: ${item.uri}`);
  }
  if (result.error) {
    printErr(`Error: ${result.error.message}`);
  }
  return result.status === 'passed' || result.status === 'passed_with_healing' ? 0 : 1;
}

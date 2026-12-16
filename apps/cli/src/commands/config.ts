import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PROJECT_CONFIG_DIR,
  PROJECT_CONFIG_FILE,
  flattenProjectParams,
  getActiveBaseUrl,
  listEnvironmentNames,
  loadProjectConfig,
  projectConfigExists,
  type UqeConfig,
} from '@uqe/configuration';
import { stringify as stringifyYaml } from 'yaml';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

async function writeConfig(projectRoot: string, config: UqeConfig): Promise<void> {
  const dir = path.join(projectRoot, PROJECT_CONFIG_DIR);
  await mkdir(dir, { recursive: true });
  const text = `# Universal QE — managed by dashboard / CLI
# Secrets live in .uqe/secrets/ (never commit values)
${stringifyYaml(config)}`;
  await writeFile(path.join(dir, PROJECT_CONFIG_FILE), text, 'utf8');
}

export async function cmdConfigShow(): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const exists = await projectConfigExists(projectRoot);
  if (!exists) {
    printErr('No project found. Run: npm run uqe -- project create --name App --url https://…');
    return 1;
  }

  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }

  const { config } = loaded.value;
  const baseUrl = getActiveBaseUrl(config) ?? '(not set)';
  const activeEnv = config.environments[config.activeEnvironment];
  const apiBaseUrl = activeEnv?.apiBaseUrl ?? '(not set)';
  const databaseUrl = activeEnv?.databaseUrl ?? '(not set)';
  const pw = (config.engines['playwright'] ?? {}) as Record<string, unknown>;
  const db = (config.engines['database'] ?? {}) as Record<string, unknown>;
  const envs = listEnvironmentNames(config);
  const bag = flattenProjectParams(config);

  println('Project configuration');
  println('─────────────────────');
  println(`Project:     ${config.project.name ?? '-'}`);
  println(`Application: ${config.project.application ?? '-'}`);
  println(`Environment: ${config.activeEnvironment}  [${envs.join(', ') || 'none'}]`);
  println(`Web URL:     ${baseUrl}`);
  println(`API URL:     ${apiBaseUrl}`);
  println(`Admin URL:   ${activeEnv?.adminUrl ?? '(not set)'}`);
  println(`DB URL:      ${databaseUrl}`);
  println(`DB file:     ${typeof db['database'] === 'string' ? db['database'] : '.uqe/data/local.db'}`);
  println(`Engine:      ${config.defaultEngine}`);
  println(`Browser:     ${typeof pw['browser'] === 'string' ? pw['browser'] : 'chromium'}`);
  println(`Headless:    ${pw['headless'] !== false ? 'yes' : 'no (headed)'}`);
  println(`AI:          ${config.ai.enabled ? 'enabled' : 'disabled'}`);
  const linkKeys = Object.keys(activeEnv?.links ?? {});
  const varKeys = Object.keys(activeEnv?.variables ?? {});
  const paramKeys = Object.keys(config.parameters ?? {});
  if (linkKeys.length) println(`Links:       ${linkKeys.join(', ')}`);
  if (varKeys.length) println(`Env vars:    ${varKeys.join(', ')}`);
  if (paramKeys.length) println(`Parameters:  ${paramKeys.join(', ')}`);
  println(`Params bag:  ${Object.keys(bag).length} keys (uqe env params)`);
  println(`Root:        ${projectRoot}`);
  println(`File:        .uqe/config.yaml`);
  println(`Secrets:     .uqe/secrets/  (uqe secret list)`);
  return 0;
}

export async function cmdConfigSet(argv: string[]): Promise<number> {
  const projectRoot = await activeProjectRoot();
  const exists = await projectConfigExists(projectRoot);
  if (!exists) {
    printErr('No project found. Run: npm run uqe -- project create --name App --url https://…');
    return 1;
  }

  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }

  const config = structuredClone(loaded.value.config) as UqeConfig;
  let changed = false;

  const url = getFlag(argv, 'url');
  const apiUrl = getFlag(argv, 'api-url');
  const dbUrl = getFlag(argv, 'db-url');
  const dbFile = getFlag(argv, 'db-file');
  const app = getFlag(argv, 'app') ?? getFlag(argv, 'application');
  const name = getFlag(argv, 'name');
  const browser = getFlag(argv, 'browser');
  const envName = getFlag(argv, 'env');
  const headed = hasFlag(argv, 'headed');
  const headlessFlag = hasFlag(argv, 'headless');
  const allowWrite = hasFlag(argv, 'allow-write');
  const denyWrite = hasFlag(argv, 'deny-write');
  const enableAi = hasFlag(argv, 'ai');
  const disableAi = hasFlag(argv, 'no-ai');

  if (envName) {
    config.activeEnvironment = envName;
    if (!config.environments[envName]) {
      config.environments[envName] = {
        label: envName,
        links: {},
        variables: {},
        secrets: [],
        credentials: {},
      };
    }
    changed = true;
  }

  const active = config.activeEnvironment;
  const current = config.environments[active] ?? {
    links: {},
    variables: {},
    secrets: [],
    credentials: {},
  };

  if (url) {
    let normalized = url;
    if (!/^https?:\/\//i.test(normalized)) {
      printErr('URL must start with http:// or https://');
      return 1;
    }
    if (!normalized.endsWith('/')) {
      normalized = `${normalized}/`;
    }
    config.environments[active] = { ...current, baseUrl: normalized };
    changed = true;
  }

  if (apiUrl) {
    if (!/^https?:\/\//i.test(apiUrl)) {
      printErr('API URL must start with http:// or https://');
      return 1;
    }
    const latest = config.environments[active] ?? current;
    config.environments[active] = { ...latest, apiBaseUrl: apiUrl.replace(/\/$/, '') };
    changed = true;
  }

  if (dbUrl) {
    if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
      printErr('Database URL must start with postgres:// or postgresql://');
      return 1;
    }
    const latest = config.environments[active] ?? current;
    config.environments[active] = { ...latest, databaseUrl: dbUrl };
    changed = true;
  }

  if (app) {
    config.project = { ...config.project, application: app };
    changed = true;
  }

  if (name) {
    config.project = { ...config.project, name };
    changed = true;
  }

  const playwright = {
    ...(config.engines['playwright'] ?? {}),
  } as Record<string, unknown>;

  if (browser) {
    if (!['chromium', 'firefox', 'webkit'].includes(browser)) {
      printErr('Invalid browser. Use: chromium, firefox, or webkit');
      return 1;
    }
    playwright['browser'] = browser;
    changed = true;
  }

  if (headed) {
    playwright['headless'] = false;
    changed = true;
  } else if (headlessFlag) {
    playwright['headless'] = true;
    changed = true;
  }

  config.engines['playwright'] = playwright;

  const database = {
    ...(config.engines['database'] ?? {}),
  } as Record<string, unknown>;

  if (dbFile) {
    database['driver'] = 'sqlite';
    database['database'] = dbFile;
    changed = true;
  }
  if (allowWrite) {
    database['allowWrite'] = true;
    changed = true;
  } else if (denyWrite) {
    database['allowWrite'] = false;
    changed = true;
  }
  if (Object.keys(database).length > 0) {
    config.engines['database'] = database;
  }

  if (enableAi) {
    config.ai = { ...config.ai, enabled: true };
    changed = true;
  } else if (disableAi) {
    config.ai = { ...config.ai, enabled: false };
    changed = true;
  }

  if (!changed) {
    printErr('Nothing to change. Examples:');
    printErr('  uqe config set --url https://my-site.com');
    printErr('  uqe config set --api-url https://api.my-site.com');
    printErr('  uqe config set --db-file .uqe/data/local.db');
    printErr('  uqe config set --db-url postgres://user:pass@localhost:5432/app');
    printErr('  uqe config set --ai');
    printErr('  uqe config set --app "My Store"');
    printErr('  uqe config set --browser firefox --headed');
    printErr('  For links/vars/secrets: uqe env set | uqe secret set');
    return 2;
  }

  await writeConfig(projectRoot, config);
  println('Configuration updated.');
  return cmdConfigShow();
}

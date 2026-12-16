import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PROJECT_CONFIG_DIR,
  PROJECT_CONFIG_FILE,
  flattenProjectParams,
  getCredentialProfile,
  getEnvLink,
  getEnvVariable,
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

function ensureEnv(config: UqeConfig, name: string): void {
  if (!config.environments[name]) {
    config.environments[name] = {
      label: name,
      links: {},
      variables: {},
      secrets: [],
      credentials: {},
    };
  }
}

export async function cmdEnv(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'list';
  const projectRoot = await activeProjectRoot();
  if (!(await projectConfigExists(projectRoot))) {
    printErr('No project found. Run: npm run uqe -- project create --name App --url https://…');
    return 1;
  }
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }
  const config = structuredClone(loaded.value.config) as UqeConfig;

  if (sub === 'list' || sub === 'ls') {
    const names = listEnvironmentNames(config);
    println(`Active: ${config.activeEnvironment}`);
    for (const name of names) {
      const env = config.environments[name];
      const mark = name === config.activeEnvironment ? '*' : ' ';
      println(`${mark} ${name}${env?.label && env.label !== name ? ` (${env.label})` : ''}`);
      if (env?.baseUrl) println(`    web:  ${env.baseUrl}`);
      if (env?.apiBaseUrl) println(`    api:  ${env.apiBaseUrl}`);
      if (env?.adminUrl) println(`    admin: ${env.adminUrl}`);
    }
    return 0;
  }

  if (sub === 'use' || sub === 'switch') {
    const name = argv[1] ?? getFlag(argv, 'env') ?? getFlag(argv, 'name');
    if (!name) {
      printErr('Usage: uqe env use <name>');
      return 2;
    }
    ensureEnv(config, name);
    config.activeEnvironment = name;
    await writeConfig(projectRoot, config);
    println(`Active environment → ${name}`);
    return 0;
  }

  if (sub === 'show') {
    const name = argv[1] ?? config.activeEnvironment;
    const env = config.environments[name];
    if (!env) {
      printErr(`Unknown environment: ${name}`);
      return 1;
    }
    println(`Environment: ${name}`);
    println(stringifyYaml(env).trimEnd());
    const cred = getCredentialProfile(config, undefined, name);
    if (cred) {
      println('Credential profile:');
      println(`  username: ${cred.username ?? '-'}`);
      println(`  passwordSecret: ${cred.passwordSecret ?? '-'}`);
      println(`  tokenSecret: ${cred.tokenSecret ?? '-'}`);
    }
    return 0;
  }

  if (sub === 'set') {
    const name = getFlag(argv, 'env') ?? config.activeEnvironment;
    ensureEnv(config, name);
    const env = { ...config.environments[name]! };
    let changed = false;

    const url = getFlag(argv, 'url');
    const apiUrl = getFlag(argv, 'api-url');
    const adminUrl = getFlag(argv, 'admin-url');
    const dbUrl = getFlag(argv, 'db-url');
    const label = getFlag(argv, 'label');
    const link = getFlag(argv, 'link'); // name=url
    const variable = getFlag(argv, 'var') ?? getFlag(argv, 'variable');
    const param = getFlag(argv, 'param');
    const activate = hasFlag(argv, 'activate') || hasFlag(argv, 'use');

    if (label) {
      env.label = label;
      changed = true;
    }
    if (url) {
      if (!/^https?:\/\//i.test(url)) {
        printErr('URL must start with http:// or https://');
        return 1;
      }
      env.baseUrl = url.endsWith('/') ? url : `${url}/`;
      changed = true;
    }
    if (apiUrl) {
      if (!/^https?:\/\//i.test(apiUrl)) {
        printErr('API URL must start with http:// or https://');
        return 1;
      }
      env.apiBaseUrl = apiUrl.replace(/\/$/, '');
      changed = true;
    }
    if (adminUrl) {
      if (!/^https?:\/\//i.test(adminUrl)) {
        printErr('Admin URL must start with http:// or https://');
        return 1;
      }
      env.adminUrl = adminUrl.replace(/\/$/, '');
      changed = true;
    }
    if (dbUrl) {
      env.databaseUrl = dbUrl;
      changed = true;
    }
    if (link) {
      const eq = link.indexOf('=');
      if (eq <= 0) {
        printErr('Use --link name=https://…');
        return 2;
      }
      const key = link.slice(0, eq).trim();
      const val = link.slice(eq + 1).trim();
      env.links = { ...(env.links ?? {}), [key]: val };
      changed = true;
    }
    if (variable) {
      const eq = variable.indexOf('=');
      if (eq <= 0) {
        printErr('Use --var key=value');
        return 2;
      }
      const key = variable.slice(0, eq).trim();
      const val = variable.slice(eq + 1).trim();
      env.variables = { ...(env.variables ?? {}), [key]: val };
      changed = true;
    }
    if (param) {
      const eq = param.indexOf('=');
      if (eq <= 0) {
        printErr('Use --param key=value');
        return 2;
      }
      const key = param.slice(0, eq).trim();
      const val = param.slice(eq + 1).trim();
      config.parameters = { ...(config.parameters ?? {}), [key]: val };
      changed = true;
    }

    if (activate) {
      config.activeEnvironment = name;
      changed = true;
    }

    if (!changed) {
      printErr('Nothing to change. Examples:');
      printErr('  uqe env set --env staging --url https://stg.example.com --activate');
      printErr('  uqe env set --link docs=https://docs.example.com');
      printErr('  uqe env set --var tenantId=acme');
      printErr('  uqe env set --param locale=en-US');
      return 2;
    }

    config.environments[name] = env;
    await writeConfig(projectRoot, config);
    println(`Environment "${name}" updated.`);
    return 0;
  }

  if (sub === 'get') {
    const key = argv[1];
    if (!key) {
      printErr('Usage: uqe env get <key|link.<name>|baseUrl|apiBaseUrl>');
      return 2;
    }
    if (key.startsWith('link.')) {
      const value = getEnvLink(config, key.slice(5));
      if (value === undefined) {
        printErr(`Link not found: ${key}`);
        return 1;
      }
      println(value);
      return 0;
    }
    if (key === 'baseUrl' || key === 'apiBaseUrl' || key === 'adminUrl' || key === 'databaseUrl') {
      const env = config.environments[config.activeEnvironment];
      const value = env?.[key as keyof typeof env];
      if (typeof value !== 'string') {
        printErr(`Not set: ${key}`);
        return 1;
      }
      println(value);
      return 0;
    }
    const value = getEnvVariable(config, key);
    if (value === undefined) {
      printErr(`Not found: ${key}`);
      return 1;
    }
    println(value);
    return 0;
  }

  if (sub === 'params' || sub === 'bag') {
    const bag = flattenProjectParams(config);
    println(stringifyYaml(bag).trimEnd());
    return 0;
  }

  printErr('Usage: uqe env list|use|show|set|get|params');
  return 2;
}

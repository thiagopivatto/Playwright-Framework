import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  getActiveBaseUrl,
  getPlaywrightEngineConfig,
  loadProjectConfig,
  projectConfigExists,
} from '@uqe/configuration';
import { getFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

/**
 * Performs a one-shot login and saves Playwright storageState for reuse.
 * Credentials via flags or env — never written to config.yaml.
 */
export async function cmdAuth(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'login';
  if (sub !== 'login' && sub !== 'save-state') {
    printErr('Usage: uqe auth login --user … --password … [--url …] [--out .uqe/auth/storage.json]');
    return 2;
  }

  const projectRoot = await activeProjectRoot();
  if (!(await projectConfigExists(projectRoot))) {
    printErr('No project found. Create one first.');
    return 1;
  }
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    printErr(loaded.error.message);
    return 1;
  }
  const config = loaded.value.config;
  const baseUrl = getFlag(argv, 'url') ?? getActiveBaseUrl(config);
  const user = getFlag(argv, 'user') ?? process.env.UQE_AUTH_USER;
  const password = getFlag(argv, 'password') ?? process.env.UQE_AUTH_PASSWORD;
  const outRel = getFlag(argv, 'out') ?? '.uqe/auth/storage.json';
  const outPath = path.isAbsolute(outRel) ? outRel : path.join(projectRoot, outRel);

  if (!baseUrl) {
    printErr('Web URL required');
    return 1;
  }
  if (!user || !password) {
    printErr('Provide --user and --password (or UQE_AUTH_USER / UQE_AUTH_PASSWORD)');
    return 1;
  }

  const engineConfig = getPlaywrightEngineConfig(config);
  const { chromium } = await import('playwright');
  await mkdir(path.dirname(outPath), { recursive: true });

  const browser = await chromium.launch({
    headless: engineConfig['headless'] !== false,
  });
  try {
    const context = await browser.newContext({
      baseURL: baseUrl,
    });
    const page = await context.newPage();
    const loginPath = getFlag(argv, 'login-path') ?? config.auth?.loginUrl ?? '/login';
    await page.goto(loginPath, { waitUntil: 'domcontentloaded' });

    // Heuristic form fill
    const userField =
      page.getByLabel(/email|user|login/i).first().or(page.getByPlaceholder(/email|user/i).first());
    const passField =
      page.getByLabel(/password|senha/i).first().or(page.locator('input[type="password"]').first());
    await userField.fill(user);
    await passField.fill(password);
    await page.getByRole('button', { name: /log\s*in|sign\s*in|entrar|submit/i }).first().click();
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);

    await context.storageState({ path: outPath });
    println(`Saved storageState: ${outPath}`);
    println('Set in config:');
    println('  auth:');
    println(`    storageState: ${outRel.replace(/\\/g, '/')}`);
    return 0;
  } catch (cause) {
    printErr(cause instanceof Error ? cause.message : String(cause));
    return 1;
  } finally {
    await browser.close();
  }
}

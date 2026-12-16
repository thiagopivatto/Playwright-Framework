import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Result } from '@uqe/shared';
import { parseConfigText } from './parse.js';
import { resolveConfig, type ResolvedConfig } from './resolve.js';
import type { UqeConfig } from './schema.js';

export const PROJECT_CONFIG_DIR = '.uqe';
export const PROJECT_CONFIG_FILE = 'config.yaml';

export function projectConfigPath(projectRoot: string = process.cwd()): string {
  return path.join(projectRoot, PROJECT_CONFIG_DIR, PROJECT_CONFIG_FILE);
}

export async function projectConfigExists(projectRoot: string = process.cwd()): Promise<boolean> {
  try {
    await access(projectConfigPath(projectRoot));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads optional `projects/_shared/uqe.yaml` then `.uqe/config.yaml`,
 * merged with env + framework defaults (shared → project → env → cli).
 */
export async function loadProjectConfig(
  projectRoot: string = process.cwd(),
  cliFlags: Record<string, unknown> = {},
): Promise<Result<ResolvedConfig, Error>> {
  const filePath = projectConfigPath(projectRoot);
  let sharedFile: Record<string, unknown> | undefined;
  let projectFile: Record<string, unknown> | undefined;

  // Shared inheritance: <repo>/projects/_shared/uqe.yaml
  const sharedCandidates = [
    path.join(projectRoot, '..', '_shared', 'uqe.yaml'),
    path.join(projectRoot, '..', '..', 'projects', '_shared', 'uqe.yaml'),
  ];
  for (const sharedPath of sharedCandidates) {
    try {
      await access(sharedPath);
      const content = await readFile(sharedPath, 'utf8');
      const parsed = parseConfigText(content, 'yaml');
      if (parsed.ok) {
        sharedFile = parsed.value;
        break;
      }
    } catch {
      // try next
    }
  }

  try {
    await access(filePath);
    const content = await readFile(filePath, 'utf8');
    const parsed = parseConfigText(content, 'yaml');
    if (!parsed.ok) {
      return parsed;
    }
    projectFile = parsed.value;
  } catch {
    // No project file yet — framework defaults + env still apply
  }

  const mergedProject =
    sharedFile || projectFile
      ? { ...(sharedFile ?? {}), ...(projectFile ?? {}) }
      : undefined;

  // Nested deep-ish merge for engines/environments when both exist
  if (sharedFile && projectFile) {
    const deepKeys = [
      'engines',
      'environments',
      'integrations',
      'ai',
      'execution',
      'reporting',
      'policy',
      'auth',
      'quarantine',
      'parameters',
    ] as const;
    const out: Record<string, unknown> = { ...sharedFile, ...projectFile };
    for (const key of deepKeys) {
      const a = sharedFile[key];
      const b = projectFile[key];
      if (
        a &&
        b &&
        typeof a === 'object' &&
        typeof b === 'object' &&
        !Array.isArray(a) &&
        !Array.isArray(b)
      ) {
        out[key] = { ...(a as object), ...(b as object) };
      }
    }
    return resolveConfig({
      projectFile: out,
      env: process.env,
      cliFlags,
    });
  }

  if (mergedProject) {
    return resolveConfig({
      projectFile: mergedProject,
      env: process.env,
      cliFlags,
    });
  }

  return resolveConfig({
    env: process.env,
    cliFlags,
  });
}

export function getActiveBaseUrl(config: UqeConfig): string | undefined {
  const envName = config.activeEnvironment;
  const env = config.environments[envName];
  return env?.baseUrl;
}

export function getPlaywrightEngineConfig(config: UqeConfig): Record<string, unknown> {
  const engine = config.engines['playwright'] ?? {};
  return { ...engine };
}

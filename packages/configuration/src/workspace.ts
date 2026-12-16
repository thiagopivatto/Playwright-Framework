import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const PROJECTS_DIR = 'projects';
export const ACTIVE_PROJECT_FILE = path.join('.uqe', 'active-project');

export function projectsRoot(repoRoot: string): string {
  return path.join(repoRoot, PROJECTS_DIR);
}

export function projectDir(repoRoot: string, slug: string): string {
  return path.join(projectsRoot(repoRoot), slug);
}

export async function listProjectSlugs(repoRoot: string): Promise<string[]> {
  const root = projectsRoot(repoRoot);
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

export async function readActiveProjectSlug(repoRoot: string): Promise<string | undefined> {
  try {
    const raw = (await readFile(path.join(repoRoot, ACTIVE_PROJECT_FILE), 'utf8')).trim();
    return raw || undefined;
  } catch {
    return undefined;
  }
}

export async function setActiveProjectSlug(repoRoot: string, slug: string): Promise<void> {
  const file = path.join(repoRoot, ACTIVE_PROJECT_FILE);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${slug}\n`, 'utf8');
}

/**
 * Resolves which folder owns `.uqe/config.yaml` and tests.
 * Prefers UQE_PROJECT env, then projects/<active>/, then sole projects/* entry, then repo root (legacy).
 */
export async function resolveProjectRoot(repoRoot: string = process.cwd()): Promise<string> {
  const fromEnv = process.env.UQE_PROJECT?.trim();
  if (fromEnv) {
    const dir = projectDir(repoRoot, fromEnv);
    try {
      await access(dir);
      return dir;
    } catch {
      // fall through
    }
  }

  const active = await readActiveProjectSlug(repoRoot);
  if (active) {
    const dir = projectDir(repoRoot, active);
    try {
      await access(dir);
      return dir;
    } catch {
      // fall through
    }
  }

  const slugs = await listProjectSlugs(repoRoot);
  if (slugs.length === 1) {
    return projectDir(repoRoot, slugs[0]!);
  }

  // Legacy: config at repo root
  try {
    await access(path.join(repoRoot, '.uqe', 'config.yaml'));
    return repoRoot;
  } catch {
    return repoRoot;
  }
}

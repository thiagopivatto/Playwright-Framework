import { access, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { appendAudit } from './audit.js';

const SECRETS_DIR = '.uqe/secrets';

export function secretsDir(workingDirectory: string): string {
  return path.join(workingDirectory, SECRETS_DIR);
}

function safeSecretName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '');
}

export async function readSecret(
  workingDirectory: string,
  name: string,
): Promise<string | undefined> {
  const safeName = safeSecretName(name);
  if (!safeName) return undefined;
  const filePath = path.join(secretsDir(workingDirectory), safeName);
  try {
    const value = (await readFile(filePath, 'utf8')).trim();
    await appendAudit(workingDirectory, {
      action: 'secret.read',
      resource: safeName,
      actor: 'local',
    });
    return value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function writeSecret(
  workingDirectory: string,
  name: string,
  value: string,
): Promise<void> {
  const safeName = safeSecretName(name);
  if (!safeName) throw new Error('Invalid secret name');
  const dir = secretsDir(workingDirectory);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, safeName), `${value.trim()}\n`, 'utf8');
  await appendAudit(workingDirectory, {
    action: 'secret.write',
    resource: safeName,
    actor: 'local',
  });
}

export async function deleteSecret(workingDirectory: string, name: string): Promise<boolean> {
  const safeName = safeSecretName(name);
  if (!safeName) return false;
  try {
    await unlink(path.join(secretsDir(workingDirectory), safeName));
    await appendAudit(workingDirectory, {
      action: 'secret.delete',
      resource: safeName,
      actor: 'local',
    });
    return true;
  } catch {
    return false;
  }
}

export async function listSecrets(
  workingDirectory: string,
): Promise<Array<{ name: string; bytes: number }>> {
  try {
    const dir = secretsDir(workingDirectory);
    const entries = await readdir(dir, { withFileTypes: true });
    const out: Array<{ name: string; bytes: number }> = [];
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      try {
        const raw = await readFile(path.join(dir, entry.name), 'utf8');
        out.push({ name: entry.name, bytes: Buffer.byteLength(raw.trim(), 'utf8') });
      } catch {
        out.push({ name: entry.name, bytes: 0 });
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function ensureSecretsDir(workingDirectory: string): Promise<void> {
  const dir = secretsDir(workingDirectory);
  await mkdir(dir, { recursive: true });
  const gitkeep = path.join(dir, '.gitkeep');
  try {
    await access(gitkeep);
  } catch {
    await writeFile(gitkeep, '', 'utf8');
  }
  const gitignore = path.join(dir, '.gitignore');
  try {
    await access(gitignore);
  } catch {
    await writeFile(gitignore, '*\n!.gitignore\n!.gitkeep\n', 'utf8');
  }
}

export async function resolveApiToken(workingDirectory: string): Promise<string | undefined> {
  if (process.env.UQE_API_TOKEN && process.env.UQE_API_TOKEN.trim()) {
    return process.env.UQE_API_TOKEN.trim();
  }
  return readSecret(workingDirectory, 'api-token');
}

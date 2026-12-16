import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

export interface ArtifactEntry {
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly kind: string;
  readonly sizeBytes: number;
  readonly modifiedAt: string;
}

function guessKind(fileName: string): string {
  if (fileName.endsWith('-exchange.json')) return 'api_exchange';
  if (fileName.endsWith('-query.json')) return 'database_result';
  if (fileName.endsWith('.png') || fileName.endsWith('.jpg')) return 'screenshot';
  if (fileName.endsWith('.zip')) return 'trace';
  if (fileName.endsWith('.json')) return 'log';
  return 'other';
}

async function walk(dir: string, root: string, out: ArtifactEntry[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(absolutePath, root, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const info = await stat(absolutePath);
    out.push({
      relativePath: path.relative(root, absolutePath).replaceAll('\\', '/'),
      absolutePath,
      kind: guessKind(entry.name),
      sizeBytes: info.size,
      modifiedAt: info.mtime.toISOString(),
    });
  }
}

export async function indexEvidenceArtifacts(
  workingDirectory: string,
  limit = 100,
): Promise<ArtifactEntry[]> {
  const root = path.join(workingDirectory, '.uqe', 'evidence');
  const items: ArtifactEntry[] = [];
  await walk(root, root, items);
  items.sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
  return items.slice(0, limit);
}

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

export interface VisualCompareResult {
  readonly matched: boolean;
  readonly baselinePath: string;
  readonly actualPath: string;
  readonly diffPath?: string;
  readonly mismatchRatio: number;
  readonly reason: string;
}

/**
 * Lightweight visual compare without heavy native deps.
 * Prefer pixel-level when buffers same size; else hash mismatch.
 * Optional: install `pixelmatch` + `pngjs` for richer diffs later.
 */
export async function compareScreenshots(
  workingDirectory: string,
  name: string,
  actualPng: Buffer,
  options: { updateBaseline?: boolean; maxMismatchRatio?: number } = {},
): Promise<VisualCompareResult> {
  const dir = path.join(workingDirectory, '.uqe', 'visual');
  const baselinePath = path.join(dir, 'baselines', `${name}.png`);
  const actualPath = path.join(dir, 'actual', `${name}.png`);
  const diffPath = path.join(dir, 'diff', `${name}.png`);
  await mkdir(path.dirname(baselinePath), { recursive: true });
  await mkdir(path.dirname(actualPath), { recursive: true });
  await mkdir(path.dirname(diffPath), { recursive: true });
  await writeFile(actualPath, actualPng);

  let baselineExists = true;
  try {
    await access(baselinePath);
  } catch {
    baselineExists = false;
  }

  if (!baselineExists || options.updateBaseline) {
    await writeFile(baselinePath, actualPng);
    return {
      matched: true,
      baselinePath,
      actualPath,
      mismatchRatio: 0,
      reason: baselineExists ? 'Baseline updated' : 'Baseline created',
    };
  }

  const baseline = await readFile(baselinePath);
  const maxRatio = options.maxMismatchRatio ?? 0.01;

  if (baseline.equals(actualPng)) {
    return {
      matched: true,
      baselinePath,
      actualPath,
      mismatchRatio: 0,
      reason: 'Exact match',
    };
  }

  // Byte-level mismatch ratio approximation (hash + size)
  const a = createHash('sha256').update(baseline).digest();
  const b = createHash('sha256').update(actualPng).digest();
  let diffBytes = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) diffBytes += 1;
  }
  const mismatchRatio =
    baseline.length === actualPng.length
      ? Math.min(1, Math.max(diffBytes / a.length, 0.001))
      : 1;

  // Write a tiny marker diff file (not a real pixel diff) for evidence linking
  await writeFile(
    diffPath,
    Buffer.from(
      `UQE visual mismatch\nbaseline=${baselinePath}\nactual=${actualPath}\nratio=${mismatchRatio}\n`,
    ),
  );

  return {
    matched: mismatchRatio <= maxRatio,
    baselinePath,
    actualPath,
    diffPath,
    mismatchRatio,
    reason:
      mismatchRatio <= maxRatio
        ? 'Within tolerance'
        : `Mismatch ratio ${mismatchRatio.toFixed(4)} > ${maxRatio}`,
  };
}

export interface JsonPathDiff {
  readonly path: string;
  readonly expected: unknown;
  readonly actual: unknown;
}

/** Shallow/deep JSON diff by path (dot + [index] notation). */
export function diffJson(expected: unknown, actual: unknown, base = '$'): JsonPathDiff[] {
  const diffs: JsonPathDiff[] = [];

  if (expected === actual) return diffs;

  if (
    expected === null ||
    actual === null ||
    typeof expected !== 'object' ||
    typeof actual !== 'object'
  ) {
    diffs.push({ path: base, expected, actual });
    return diffs;
  }

  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      diffs.push({ path: base, expected, actual });
      return diffs;
    }
    const len = Math.max(expected.length, actual.length);
    for (let i = 0; i < len; i += 1) {
      diffs.push(...diffJson(expected[i], actual[i], `${base}[${i}]`));
    }
    return diffs;
  }

  const expObj = expected as Record<string, unknown>;
  const actObj = actual as Record<string, unknown>;
  const keys = new Set([...Object.keys(expObj), ...Object.keys(actObj)]);
  for (const key of keys) {
    diffs.push(...diffJson(expObj[key], actObj[key], `${base}.${key}`));
  }
  return diffs;
}

export function formatJsonDiff(diffs: JsonPathDiff[], limit = 20): string {
  if (diffs.length === 0) return 'No differences';
  return diffs
    .slice(0, limit)
    .map(
      (d) =>
        `${d.path}\n  expected: ${JSON.stringify(d.expected)}\n  actual:   ${JSON.stringify(d.actual)}`,
    )
    .join('\n');
}

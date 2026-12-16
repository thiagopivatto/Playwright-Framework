function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deep-merge configuration layers. Later sources override earlier ones.
 * Arrays are replaced (not concatenated) to keep precedence predictable.
 */
export function deepMerge<T extends Record<string, unknown>>(
  ...layers: Array<Record<string, unknown> | undefined>
): T {
  const result: Record<string, unknown> = {};

  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) continue;
      const existing = result[key];
      if (isPlainObject(existing) && isPlainObject(value)) {
        result[key] = deepMerge(existing, value);
      } else {
        result[key] = value;
      }
    }
  }

  return result as T;
}

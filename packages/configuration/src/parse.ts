import { parse as parseYaml } from 'yaml';
import { configError, type Result, err, ok } from '@uqe/shared';

export function parseConfigText(
  content: string,
  format: 'yaml' | 'json' | 'auto' = 'auto',
): Result<Record<string, unknown>, Error> {
  const trimmed = content.trim();
  if (!trimmed) {
    return ok({});
  }

  const resolvedFormat =
    format === 'auto' ? (trimmed.startsWith('{') || trimmed.startsWith('[') ? 'json' : 'yaml') : format;

  try {
    if (resolvedFormat === 'json') {
      const value: unknown = JSON.parse(trimmed);
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return err(configError('JSON configuration root must be an object'));
      }
      return ok(value as Record<string, unknown>);
    }

    const value: unknown = parseYaml(trimmed);
    if (value === null || value === undefined) {
      return ok({});
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      return err(configError('YAML configuration root must be an object'));
    }
    return ok(value as Record<string, unknown>);
  } catch (cause) {
    return err(
      configError(`Failed to parse ${resolvedFormat} configuration`, {
        cause: cause instanceof Error ? cause.message : String(cause),
      }),
    );
  }
}

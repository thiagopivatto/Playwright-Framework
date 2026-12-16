import { configError, type Result, err, ok } from '@uqe/shared';
import { configFromEnv } from './env.js';
import { deepMerge } from './merge.js';
import { FRAMEWORK_DEFAULTS, UqeConfigSchema, type UqeConfig } from './schema.js';

export interface ResolveConfigInput {
  /** Organization-level defaults */
  readonly organization?: Record<string, unknown>;
  /** Environment overlay (qa/staging/etc.) */
  readonly environmentOverlay?: Record<string, unknown>;
  /** Project file contents (.uqe/config.yaml|json) */
  readonly projectFile?: Record<string, unknown>;
  /** Process env (defaults to process.env) */
  readonly env?: NodeJS.ProcessEnv;
  /** Highest precedence CLI flag overrides */
  readonly cliFlags?: Record<string, unknown>;
}

export interface ResolvedConfig {
  readonly config: UqeConfig;
  readonly sources: readonly string[];
}

/**
 * Resolves configuration using documented precedence (lowest → highest applied last):
 * framework defaults → organization → environment overlay → project file → env vars → CLI flags
 */
export function resolveConfig(input: ResolveConfigInput = {}): Result<ResolvedConfig, Error> {
  const sources: string[] = ['framework-defaults'];
  const layers: Array<Record<string, unknown>> = [
    FRAMEWORK_DEFAULTS as unknown as Record<string, unknown>,
  ];

  if (input.organization) {
    layers.push(input.organization);
    sources.push('organization');
  }
  if (input.environmentOverlay) {
    layers.push(input.environmentOverlay);
    sources.push('environment-overlay');
  }
  if (input.projectFile) {
    layers.push(input.projectFile);
    sources.push('project-file');
  }

  const envLayer = configFromEnv(input.env);
  if (Object.keys(envLayer).length > 0) {
    layers.push(envLayer);
    sources.push('environment-variables');
  }

  if (input.cliFlags) {
    layers.push(input.cliFlags);
    sources.push('cli-flags');
  }

  const merged = deepMerge<Record<string, unknown>>(...layers);
  const parsed = UqeConfigSchema.safeParse(merged);

  if (!parsed.success) {
    return err(
      configError('Configuration validation failed', {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          message: issue.message,
          code: issue.code,
        })),
      }),
    );
  }

  return ok({ config: parsed.data, sources });
}

/**
 * Maps UQE_* environment variables into a partial config object.
 *
 * Precedence documentation:
 * 1. CLI flags (highest) — applied by callers after resolveConfig
 * 2. Environment variables (this module)
 * 3. Project config file
 * 4. Environment overlays
 * 5. Organization defaults
 * 6. Framework defaults (lowest)
 */
export function configFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  const partial: Record<string, unknown> = {};

  if (env['UQE_LOG_LEVEL']) {
    partial['logLevel'] = env['UQE_LOG_LEVEL'];
  }
  if (env['UQE_DEFAULT_ENGINE']) {
    partial['defaultEngine'] = env['UQE_DEFAULT_ENGINE'];
  }
  if (env['UQE_AI_ENABLED'] !== undefined) {
    partial['ai'] = {
      enabled: env['UQE_AI_ENABLED'] === '1' || env['UQE_AI_ENABLED']?.toLowerCase() === 'true',
      ...(env['UQE_AI_PROVIDER'] ? { provider: env['UQE_AI_PROVIDER'] } : {}),
      ...(env['UQE_SELF_HEALING_LEVEL']
        ? { selfHealingLevel: Number(env['UQE_SELF_HEALING_LEVEL']) }
        : {}),
    };
  }
  if (env['UQE_EXECUTION_WORKERS']) {
    partial['execution'] = {
      workers: Number(env['UQE_EXECUTION_WORKERS']),
      ...(env['UQE_EXECUTION_TIMEOUT_MS']
        ? { timeoutMs: Number(env['UQE_EXECUTION_TIMEOUT_MS']) }
        : {}),
      ...(env['UQE_EXECUTION_RETRIES'] ? { retries: Number(env['UQE_EXECUTION_RETRIES']) } : {}),
    };
  } else if (env['UQE_EXECUTION_TIMEOUT_MS'] || env['UQE_EXECUTION_RETRIES']) {
    partial['execution'] = {
      ...(env['UQE_EXECUTION_TIMEOUT_MS']
        ? { timeoutMs: Number(env['UQE_EXECUTION_TIMEOUT_MS']) }
        : {}),
      ...(env['UQE_EXECUTION_RETRIES'] ? { retries: Number(env['UQE_EXECUTION_RETRIES']) } : {}),
    };
  }

  return partial;
}

import type { UqeConfig } from '@uqe/configuration';

export interface PolicyViolation {
  readonly code: string;
  readonly message: string;
}

export interface PolicyContext {
  readonly headed?: boolean;
  readonly allowWrite?: boolean;
  readonly environment?: string;
}

/**
 * Lightweight policy engine — e.g. prod never headed / never allowWrite.
 */
export function evaluatePolicy(
  config: UqeConfig,
  ctx: PolicyContext,
): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  const env = (ctx.environment ?? config.activeEnvironment ?? 'local').toLowerCase();
  const isProd = env === 'prod' || env === 'production';

  const policy = (config as UqeConfig & { policy?: Record<string, unknown> }).policy ?? {};
  const blockHeadedProd = policy['blockHeadedInProd'] !== false;
  const blockWriteProd = policy['blockWriteInProd'] !== false;

  if (isProd && blockHeadedProd && ctx.headed) {
    violations.push({
      code: 'POLICY_HEADED_PROD',
      message: 'Headed browser runs are blocked in production environments',
    });
  }

  if (isProd && blockWriteProd && ctx.allowWrite) {
    violations.push({
      code: 'POLICY_WRITE_PROD',
      message: 'Database allowWrite is blocked in production environments',
    });
  }

  return violations;
}

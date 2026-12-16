import {
  invalidResult,
  validResult,
  type AutomationEngine,
  type EngineCapabilities,
  type EngineSession,
  type EngineSessionContext,
  type ValidationResult,
} from '@uqe/contracts';
import { ApiEngineConfigSchema } from './config.js';
import { ApiEngineSession } from './session.js';

export const API_ENGINE_ID = 'api';

export class ApiEngine implements AutomationEngine {
  readonly id = API_ENGINE_ID;
  readonly name = 'API Testing Engine';
  readonly version = '0.1.0';
  readonly platform = 'api' as const;

  capabilities(): EngineCapabilities {
    return {
      platform: 'api',
      features: ['api.http', 'api.rest', 'api.headers', 'api.json', 'api.status'],
    };
  }

  validateConfig(config: unknown): ValidationResult {
    const parsed = ApiEngineConfigSchema.safeParse(config ?? {});
    if (!parsed.success) {
      return invalidResult(
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          message: issue.message,
          code: issue.code,
        })),
      );
    }
    return validResult();
  }

  async createSession(ctx: EngineSessionContext): Promise<EngineSession> {
    const parsed = ApiEngineConfigSchema.parse(ctx.config ?? {});
    const session = new ApiEngineSession(ctx, parsed);
    await session.start();
    return session;
  }
}

export function createApiEngine(): ApiEngine {
  return new ApiEngine();
}

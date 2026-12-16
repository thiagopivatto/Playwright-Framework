import {
  invalidResult,
  validResult,
  type AutomationEngine,
  type EngineCapabilities,
  type EngineSession,
  type EngineSessionContext,
  type ValidationResult,
} from '@uqe/contracts';
import { DatabaseEngineConfigSchema } from './config.js';
import { DatabaseEngineSession } from './session.js';

export const DATABASE_ENGINE_ID = 'database';

export class DatabaseEngine implements AutomationEngine {
  readonly id = DATABASE_ENGINE_ID;
  readonly name = 'Database Testing Engine';
  readonly version = '0.1.0';
  readonly platform = 'database' as const;

  capabilities(): EngineCapabilities {
    return {
      platform: 'database',
      features: ['db.query', 'db.select', 'db.assert', 'db.sqlite', 'db.postgres'],
      databases: ['sqlite', 'postgres'],
    };
  }

  validateConfig(config: unknown): ValidationResult {
    const parsed = DatabaseEngineConfigSchema.safeParse(config ?? {});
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
    const parsed = DatabaseEngineConfigSchema.parse(ctx.config ?? {});
    const session = new DatabaseEngineSession(ctx, parsed);
    await session.start();
    return session;
  }
}

export function createDatabaseEngine(): DatabaseEngine {
  return new DatabaseEngine();
}

import {
  invalidResult,
  validResult,
  type AutomationEngine,
  type EngineCapabilities,
  type EngineSession,
  type EngineSessionContext,
  type ValidationResult,
} from '@uqe/contracts';
import { PlaywrightEngineConfigSchema } from './config.js';
import { PlaywrightEngineSession } from './session.js';

export const PLAYWRIGHT_ENGINE_ID = 'playwright';

export class PlaywrightWebEngine implements AutomationEngine {
  readonly id = PLAYWRIGHT_ENGINE_ID;
  readonly name = 'Playwright Web Engine';
  readonly version = '0.1.0';
  readonly platform = 'web' as const;

  capabilities(): EngineCapabilities {
    return {
      platform: 'web',
      features: [
        'web.browser.chromium',
        'web.browser.firefox',
        'web.browser.webkit',
        'web.headless',
        'web.headed',
        'web.screenshot',
        'web.trace',
      ],
      browsers: ['chromium', 'firefox', 'webkit'],
    };
  }

  validateConfig(config: unknown): ValidationResult {
    const parsed = PlaywrightEngineConfigSchema.safeParse(config ?? {});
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
    const parsed = PlaywrightEngineConfigSchema.parse(ctx.config ?? {});
    const session = new PlaywrightEngineSession(ctx, parsed);
    await session.start();
    return session;
  }
}

export function createPlaywrightWebEngine(): PlaywrightWebEngine {
  return new PlaywrightWebEngine();
}

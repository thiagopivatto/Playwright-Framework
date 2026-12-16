import { describe, expect, it } from 'vitest';
import type {
  AutomationEngine,
  EngineSession,
  EngineSessionContext,
  ExecuteTestRequest,
  ValidationResult,
} from '@uqe/contracts';
import { validResult } from '@uqe/contracts';
import { EngineRegistry } from './registry.js';

function createFakeEngine(
  id: string,
  features: string[],
  platform: 'web' | 'api' = 'web',
): AutomationEngine {
  return {
    id,
    name: id,
    version: '0.1.0',
    platform,
    capabilities: () => ({ platform, features }),
    validateConfig: (_config: unknown): ValidationResult => validResult(),
    createSession: async (_ctx: EngineSessionContext): Promise<EngineSession> => ({
      execute: async (_request: ExecuteTestRequest) => ({
        status: 'passed' as const,
        durationMs: 1,
        assertions: [],
        evidence: [],
        engine: { id, version: '0.1.0' },
        metadata: {},
      }),
      collectEvidence: async () => [],
      dispose: async () => undefined,
    }),
  };
}

describe('EngineRegistry', () => {
  it('registers and lists engines', () => {
    const registry = new EngineRegistry();
    expect(registry.register(createFakeEngine('playwright', ['web.screenshot'])).ok).toBe(true);
    expect(registry.list('web')).toHaveLength(1);
    expect(registry.get('playwright')?.id).toBe('playwright');
  });

  it('selects by capability requirements', () => {
    const registry = new EngineRegistry();
    registry.register(createFakeEngine('basic', ['web.screenshot']));
    registry.register(createFakeEngine('full', ['web.screenshot', 'web.trace']));

    const selected = registry.select({
      platform: 'web',
      requiredCapabilities: ['web.trace'],
    });
    expect(selected.ok).toBe(true);
    if (!selected.ok) return;
    expect(selected.value.id).toBe('full');
  });

  it('fails when required capability is missing', () => {
    const registry = new EngineRegistry();
    registry.register(createFakeEngine('basic', ['web.screenshot']));
    const selected = registry.select({
      engineId: 'basic',
      requiredCapabilities: ['web.video'],
    });
    expect(selected.ok).toBe(false);
  });
});

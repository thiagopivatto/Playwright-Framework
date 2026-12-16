import { describe, expect, it } from 'vitest';
import type {
  AutomationEngine,
  EngineSession,
  EngineSessionContext,
  ExecuteTestRequest,
  ValidationResult,
} from '@uqe/contracts';
import { validResult } from '@uqe/contracts';
import { createCoreServices } from './container.js';

function createPassingEngine(): AutomationEngine {
  return {
    id: 'fake-web',
    name: 'Fake Web',
    version: '0.1.0',
    platform: 'web',
    capabilities: () => ({ platform: 'web', features: ['web.screenshot'] }),
    validateConfig: (_config: unknown): ValidationResult => validResult(),
    createSession: async (_ctx: EngineSessionContext): Promise<EngineSession> => ({
      execute: async (request: ExecuteTestRequest) => ({
        status: 'passed' as const,
        durationMs: 5,
        assertions: [{ name: 'smoke', passed: true }],
        evidence: [],
        engine: { id: 'fake-web', version: '0.1.0' },
        metadata: { testName: request.name },
      }),
      collectEvidence: async () => [],
      dispose: async () => undefined,
    }),
  };
}

describe('LocalExecutor', () => {
  it('executes a test through a registered engine', async () => {
    const core = createCoreServices();
    expect(core.engines.register(createPassingEngine()).ok).toBe(true);

    const outcome = await core.executor.execute({
      selection: { engineId: 'fake-web' },
      session: {
        organizationId: 'org_1',
        projectId: 'proj_1',
        environmentId: 'qa',
        workingDirectory: process.cwd(),
        config: {},
      },
      test: {
        testId: 't1',
        name: 'smoke',
        sourcePath: 'tests/smoke.spec.ts',
        tags: ['smoke'],
        timeoutMs: 10_000,
        metadata: {},
      },
    });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.value.result.status).toBe('passed');
    expect(outcome.value.executionId.length).toBe(26);
  });
});

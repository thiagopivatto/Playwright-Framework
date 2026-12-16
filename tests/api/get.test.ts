import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApiEngine } from '@uqe/engine-api';
import { loadTargets } from '../helpers/load-config.js';

describe('api GET', () => {
  it('calls GET on the configured API base URL', async () => {
    const { apiUrl, config } = await loadTargets();
    const baseUrl = apiUrl ?? 'https://httpbin.org';
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-api-'));

    const engine = createApiEngine();
    const session = await engine.createSession({
      organizationId: 'local',
      projectId: config.project.slug ?? 'local',
      environmentId: config.activeEnvironment,
      workingDirectory,
      config: {
        ...(config.engines['api'] ?? {}),
        baseUrl,
      },
    });

    try {
      const result = await session.execute({
        testId: 'api-get',
        name: 'GET /get returns 200',
        sourcePath: 'tests/api/get.test.ts',
        tags: ['api', 'get'],
        timeoutMs: 30_000,
        metadata: {
          method: 'GET',
          path: '/get',
          expectStatus: '200',
        },
      });

      expect(result.status).toBe('passed');
      expect(result.metadata['status']).toBe('200');
    } finally {
      await session.dispose();
    }
  }, 60_000);
});

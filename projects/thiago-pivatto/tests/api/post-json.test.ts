import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApiEngine } from '@uqe/engine-api';
import { loadTargets } from '../helpers/load-config.js';

describe('api POST JSON', () => {
  it('posts JSON and expects 200', async () => {
    const { apiUrl, config } = await loadTargets();
    const baseUrl = apiUrl ?? 'https://httpbin.org';
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-api-post-'));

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
        testId: 'api-post',
        name: 'POST /post with JSON body',
        sourcePath: 'tests/api/post-json.test.ts',
        tags: ['api', 'post'],
        timeoutMs: 30_000,
        metadata: {
          method: 'POST',
          path: '/post',
          expectStatus: '200',
          body: JSON.stringify({ hello: 'uqe', ok: true }),
        },
      });

      expect(result.status).toBe('passed');
      expect(result.evidence.some((item) => item.kind === 'api_exchange')).toBe(true);
    } finally {
      await session.dispose();
    }
  }, 60_000);
});

import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApiEngine } from './engine.js';

describe('ApiEngine', () => {
  const engine = createApiEngine();

  it('advertises API capabilities', () => {
    const caps = engine.capabilities();
    expect(caps.platform).toBe('api');
    expect(caps.features).toContain('api.http');
  });

  it('validates configuration', () => {
    expect(engine.validateConfig({ timeoutMs: 1000 }).valid).toBe(true);
    expect(engine.validateConfig({ timeoutMs: -1 }).valid).toBe(false);
  });
});

describe('ApiEngine live HTTP', () => {
  it('GETs httpbin and asserts status 200', async () => {
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-api-'));
    const engine = createApiEngine();
    const session = await engine.createSession({
      organizationId: 'org_demo',
      projectId: 'proj_demo',
      environmentId: 'local',
      workingDirectory,
      config: {
        baseUrl: 'https://httpbin.org',
        timeoutMs: 30_000,
      },
    });

    try {
      const result = await session.execute({
        testId: 'api-get',
        name: 'GET /get',
        sourcePath: 'tests/api/get.ts',
        tags: ['api', 'smoke'],
        timeoutMs: 30_000,
        metadata: {
          method: 'GET',
          path: '/get',
          expectStatus: '200',
        },
      });

      expect(result.status).toBe('passed');
      expect(result.evidence.some((item) => item.kind === 'api_exchange')).toBe(true);
    } finally {
      await session.dispose();
    }
  }, 60_000);
});

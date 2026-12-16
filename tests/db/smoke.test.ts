import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDatabaseEngine } from '@uqe/engine-database';
import { loadTargets } from '../helpers/load-config.js';

describe('project database smoke', () => {
  it('SELECT 1 against SQLite (in-memory)', async () => {
    const { config } = await loadTargets();
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-db-'));
    const dbEngine = (config.engines['database'] ?? {}) as Record<string, unknown>;
    const env = config.environments[config.activeEnvironment] ?? {};

    const engine = createDatabaseEngine();
    const session = await engine.createSession({
      organizationId: 'local',
      projectId: config.project.slug ?? 'local',
      environmentId: config.activeEnvironment,
      workingDirectory,
      config: {
        driver: typeof dbEngine['driver'] === 'string' ? dbEngine['driver'] : 'sqlite',
        database: ':memory:',
        allowWrite: false,
        timeoutMs: 10_000,
        ...(typeof env.databaseUrl === 'string' && env.databaseUrl.length > 0
          ? { connectionString: env.databaseUrl }
          : {}),
      },
    });

    try {
      const result = await session.execute({
        testId: 'project-db-smoke',
        name: 'Database smoke SELECT 1',
        sourcePath: 'tests/db/smoke.test.ts',
        tags: ['smoke', 'db'],
        timeoutMs: 10_000,
        metadata: {
          query: 'SELECT 1 AS ok',
          expectMinRows: '1',
        },
      });
      expect(result.status).toBe('passed');
    } finally {
      await session.dispose();
    }
  });
});

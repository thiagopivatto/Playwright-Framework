import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertSqlAllowed } from './sql-guard.js';
import { createDatabaseEngine } from './engine.js';

describe('sql-guard', () => {
  it('allows SELECT when read-only', () => {
    expect(() => assertSqlAllowed('SELECT 1', false)).not.toThrow();
  });

  it('blocks INSERT when read-only', () => {
    expect(() => assertSqlAllowed('INSERT INTO t VALUES (1)', false)).toThrow(/allowWrite/i);
  });

  it('allows INSERT when write enabled', () => {
    expect(() => assertSqlAllowed('INSERT INTO t VALUES (1)', true)).not.toThrow();
  });
});

describe('DatabaseEngine', () => {
  const engine = createDatabaseEngine();

  it('advertises database capabilities', () => {
    const caps = engine.capabilities();
    expect(caps.platform).toBe('database');
    expect(caps.features).toContain('db.query');
    expect(caps.databases).toContain('sqlite');
  });

  it('validates configuration', () => {
    expect(engine.validateConfig({ driver: 'sqlite' }).valid).toBe(true);
    expect(engine.validateConfig({ timeoutMs: -1 }).valid).toBe(false);
  });
});

describe('DatabaseEngine SQLite live', () => {
  it('runs SELECT 1 against an in-memory database', async () => {
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-db-'));
    const engine = createDatabaseEngine();
    const session = await engine.createSession({
      organizationId: 'org_demo',
      projectId: 'proj_demo',
      environmentId: 'local',
      workingDirectory,
      config: {
        driver: 'sqlite',
        database: ':memory:',
        allowWrite: false,
        timeoutMs: 5_000,
      },
    });

    try {
      const result = await session.execute({
        testId: 'db-select',
        name: 'SELECT 1',
        sourcePath: 'tests/db/smoke.ts',
        tags: ['db', 'smoke'],
        timeoutMs: 5_000,
        metadata: {
          query: 'SELECT 1 AS ok',
          expectMinRows: '1',
        },
      });

      expect(result.status).toBe('passed');
      expect(result.evidence.some((item) => item.kind === 'database_result')).toBe(true);
    } finally {
      await session.dispose();
    }
  });

  it('rejects write SQL when allowWrite is false', async () => {
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-db-'));
    const engine = createDatabaseEngine();
    const session = await engine.createSession({
      organizationId: 'org_demo',
      projectId: 'proj_demo',
      environmentId: 'local',
      workingDirectory,
      config: {
        driver: 'sqlite',
        database: ':memory:',
        allowWrite: false,
      },
    });

    try {
      const result = await session.execute({
        testId: 'db-write-blocked',
        name: 'blocked insert',
        sourcePath: 'tests/db/write.ts',
        tags: ['db'],
        timeoutMs: 5_000,
        metadata: {
          query: 'CREATE TABLE t (id INTEGER)',
        },
      });
      expect(result.status).toBe('error');
      expect(result.error?.message).toMatch(/allowWrite/i);
    } finally {
      await session.dispose();
    }
  });
});

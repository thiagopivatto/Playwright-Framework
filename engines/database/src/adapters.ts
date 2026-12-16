import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseEngineConfig } from './config.js';
import { resolveDriver } from './config.js';

const require = createRequire(import.meta.url);

export interface QueryResult {
  readonly columns: string[];
  readonly rows: Record<string, unknown>[];
  readonly rowCount: number;
}

export interface DatabaseAdapter {
  readonly driver: 'sqlite' | 'postgres';
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
  dispose(): Promise<void>;
}

interface SqliteDatabase {
  prepare(sql: string): {
    all(...params: unknown[]): Record<string, unknown>[];
    columns?(): { name: string }[];
  };
  close(): void;
}

export async function createDatabaseAdapter(
  config: DatabaseEngineConfig,
  workingDirectory: string,
): Promise<DatabaseAdapter> {
  const driver = resolveDriver(config);
  if (driver === 'postgres') {
    return createPostgresAdapter(config);
  }
  return createSqliteAdapter(config, workingDirectory);
}

async function createSqliteAdapter(
  config: DatabaseEngineConfig,
  workingDirectory: string,
): Promise<DatabaseAdapter> {
  // createRequire avoids Vitest rewriting `node:sqlite` → bare `sqlite`
  const sqlite = require('node:sqlite') as {
    DatabaseSync: new (path: string) => SqliteDatabase;
  };

  const dbPath =
    config.database === ':memory:'
      ? ':memory:'
      : path.isAbsolute(config.database)
        ? config.database
        : path.join(workingDirectory, config.database);

  if (dbPath !== ':memory:') {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  // Open writable so a missing file can be created; SQL guard enforces read-only policy.
  const db = new sqlite.DatabaseSync(dbPath);

  return {
    driver: 'sqlite',
    async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...params);
      const columns =
        typeof stmt.columns === 'function'
          ? stmt.columns().map((c) => c.name)
          : rows[0]
            ? Object.keys(rows[0])
            : [];
      return { columns, rows, rowCount: rows.length };
    },
    async dispose(): Promise<void> {
      db.close();
    },
  };
}

interface PostgresClient {
  connect(): Promise<void>;
  query(
    sql: string,
    params?: unknown[],
  ): Promise<{
    rows?: Record<string, unknown>[];
    fields?: { name: string }[];
    rowCount?: number | null;
  }>;
  end(): Promise<void>;
}

async function createPostgresAdapter(config: DatabaseEngineConfig): Promise<DatabaseAdapter> {
  const connectionString = config.connectionString;
  if (!connectionString) {
    throw new Error('PostgreSQL driver requires connectionString (postgres://…)');
  }

  let client: PostgresClient;
  try {
    const pg = (await import('pg')) as {
      default?: { Client: new (config: Record<string, unknown>) => PostgresClient };
      Client: new (config: Record<string, unknown>) => PostgresClient;
    };
    const Client = pg.Client ?? pg.default?.Client;
    if (!Client) {
      throw new Error('pg.Client not found');
    }
    client = new Client({
      connectionString,
      connectionTimeoutMillis: Math.min(config.timeoutMs, 10_000),
      statement_timeout: config.timeoutMs,
    });
  } catch (cause) {
    throw new Error(
      `PostgreSQL support requires the optional "pg" package. Run: npm install pg (${
        cause instanceof Error ? cause.message : String(cause)
      })`,
    );
  }

  await client.connect();

  return {
    driver: 'postgres',
    async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
      const result = await client.query(sql, params);
      const rows = result.rows ?? [];
      const columns =
        result.fields?.map((field) => field.name) ?? (rows[0] ? Object.keys(rows[0]) : []);
      return {
        columns,
        rows,
        rowCount: typeof result.rowCount === 'number' ? result.rowCount : rows.length,
      };
    },
    async dispose(): Promise<void> {
      await client.end();
    },
  };
}

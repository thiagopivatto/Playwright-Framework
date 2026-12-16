import { z } from 'zod';

export const DatabaseEngineConfigSchema = z.object({
  /** sqlite (local default) or postgres */
  driver: z.enum(['sqlite', 'postgres']).default('sqlite'),
  /** SQLite file path (relative to working directory) or :memory: */
  database: z.string().default('.uqe/data/local.db'),
  /** PostgreSQL connection URL (postgres://…); overrides driver when set */
  connectionString: z.string().optional(),
  /** When false (default), only read-only SQL is allowed */
  allowWrite: z.boolean().default(false),
  timeoutMs: z.number().int().positive().default(15_000),
  /** Max rows stored in evidence */
  maxRows: z.number().int().positive().default(100),
  /** Optional schema allowlist (e.g. public, app) — empty = no restriction */
  allowedSchemas: z.array(z.string()).default([]),
});

export type DatabaseEngineConfig = z.infer<typeof DatabaseEngineConfigSchema>;

export function resolveDriver(config: DatabaseEngineConfig): 'sqlite' | 'postgres' {
  if (config.connectionString && /^postgres(ql)?:\/\//i.test(config.connectionString)) {
    return 'postgres';
  }
  return config.driver;
}

import { z } from 'zod';

export const ApiEngineConfigSchema = z.object({
  baseUrl: z.string().url().optional(),
  timeoutMs: z.number().int().positive().default(30_000),
  defaultHeaders: z.record(z.string()).default({}),
  bearerToken: z.string().optional(),
  apiKeyHeader: z.string().optional(),
  apiKeyValue: z.string().optional(),
});

export type ApiEngineConfig = z.infer<typeof ApiEngineConfigSchema>;

import { z } from 'zod';

export const FrameworkDefaultsSchema = z.object({
  logLevel: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  defaultEngine: z.string().default('playwright'),
  execution: z
    .object({
      timeoutMs: z.number().int().positive().default(60_000),
      retries: z.number().int().nonnegative().default(0),
      workers: z.number().int().positive().default(1),
    })
    .default({}),
  ai: z
    .object({
      enabled: z.boolean().default(false),
      provider: z.string().optional(),
      selfHealingLevel: z.number().int().min(0).max(4).default(0),
    })
    .default({}),
  reporting: z
    .object({
      formats: z.array(z.enum(['json', 'html', 'junit'])).default(['json']),
    })
    .default({}),
});

export const UqeConfigSchema = FrameworkDefaultsSchema.extend({
  project: z
    .object({
      name: z.string().min(1).optional(),
      slug: z.string().min(1).optional(),
      root: z.string().optional(),
    })
    .default({}),
  environments: z
    .record(
      z.object({
        baseUrl: z.string().url().optional(),
        apiBaseUrl: z.string().url().optional(),
        variables: z.record(z.string()).default({}),
      }),
    )
    .default({}),
  engines: z.record(z.record(z.unknown())).default({}),
  integrations: z.record(z.record(z.unknown())).default({}),
});

export type UqeConfig = z.infer<typeof UqeConfigSchema>;

export const FRAMEWORK_DEFAULTS: UqeConfig = UqeConfigSchema.parse({});

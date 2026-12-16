import { z } from 'zod';

/** Named URL bookmarks for a project environment (admin, docs, staging UI, …). */
export const LinkMapSchema = z.record(z.string().min(1)).default({});

/**
 * Credential profile — passwords/tokens stay as secret *names*
 * resolved from `.uqe/secrets/<name>` (never stored in config.yaml).
 */
export const CredentialProfileSchema = z.object({
  username: z.string().optional(),
  email: z.string().optional(),
  /** Secret file name for password */
  passwordSecret: z.string().optional(),
  /** Secret file name for API token / bearer */
  tokenSecret: z.string().optional(),
  notes: z.string().optional(),
});

export const EnvironmentSchema = z.object({
  label: z.string().optional(),
  baseUrl: z.string().url().optional(),
  apiBaseUrl: z.string().url().optional(),
  databaseUrl: z.string().optional(),
  adminUrl: z.string().url().optional(),
  /** Extra named links for this environment */
  links: LinkMapSchema,
  /** Non-secret key/value params (feature flags, tenant ids, …) */
  variables: z.record(z.string()).default({}),
  /** Secret key names that belong to this environment */
  secrets: z.array(z.string()).optional().default([]),
  /** Named login profiles for this environment */
  credentials: z.record(CredentialProfileSchema).default({}),
});

export const FrameworkDefaultsSchema = z.object({
  logLevel: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  defaultEngine: z.string().default('playwright'),
  execution: z
    .object({
      timeoutMs: z.number().int().positive().default(60_000),
      stepTimeoutMs: z.number().int().positive().default(15_000),
      suiteBudgetMs: z.number().int().nonnegative().default(0),
      retries: z.number().int().nonnegative().default(0),
      retryFlakyOnly: z.boolean().default(true),
      workers: z.number().int().positive().default(1),
      failFast: z.boolean().default(false),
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
      formats: z
        .array(z.enum(['json', 'html', 'junit', 'allure', 'otlp']))
        .default(['json']),
      stepTimeline: z.boolean().default(true),
    })
    .default({}),
  policy: z
    .object({
      blockHeadedInProd: z.boolean().default(true),
      blockWriteInProd: z.boolean().default(true),
    })
    .default({}),
  quarantine: z
    .object({
      enabled: z.boolean().default(false),
      threshold: z.number().min(0).max(1).default(0.4),
    })
    .default({}),
  auth: z
    .object({
      storageState: z.string().optional(),
      loginUrl: z.string().optional(),
      /** Default credential profile name under environments.*.credentials */
      defaultCredential: z.string().optional(),
    })
    .default({}),
});

export const UqeConfigSchema = FrameworkDefaultsSchema.extend({
  project: z
    .object({
      name: z.string().min(1).optional(),
      slug: z.string().min(1).optional(),
      root: z.string().optional(),
      application: z.string().min(1).optional(),
      template: z.string().optional(),
      description: z.string().optional(),
      owner: z.string().optional(),
      tags: z.array(z.string()).default([]),
    })
    .default({}),
  activeEnvironment: z.string().default('local'),
  environments: z.record(EnvironmentSchema).default({}),
  /** Project-wide non-secret parameters (shared across envs unless overridden) */
  parameters: z.record(z.string()).default({}),
  engines: z.record(z.record(z.unknown())).default({}),
  integrations: z.record(z.record(z.unknown())).default({}),
});

export type UqeConfig = z.infer<typeof UqeConfigSchema>;
export type EnvironmentConfig = z.infer<typeof EnvironmentSchema>;
export type CredentialProfile = z.infer<typeof CredentialProfileSchema>;

export const FRAMEWORK_DEFAULTS: UqeConfig = UqeConfigSchema.parse({});

import { z } from 'zod';

export const PlaywrightEngineConfigSchema = z.object({
  browser: z.enum(['chromium', 'firefox', 'webkit']).default('chromium'),
  headless: z.boolean().default(true),
  baseUrl: z.string().url().optional(),
  navigationTimeoutMs: z.number().int().positive().default(30_000),
  screenshotOnFinish: z.boolean().default(true),
  trace: z.boolean().default(false),
  viewport: z
    .object({
      width: z.number().int().positive().default(1280),
      height: z.number().int().positive().default(720),
    })
    .default({}),
});

export type PlaywrightEngineConfig = z.infer<typeof PlaywrightEngineConfigSchema>;

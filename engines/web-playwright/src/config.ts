import { z } from 'zod';

export const PlaywrightEngineConfigSchema = z.object({
  browser: z.enum(['chromium', 'firefox', 'webkit']).default('chromium'),
  headless: z.boolean().default(true),
  baseUrl: z.string().url().optional(),
  navigationTimeoutMs: z.number().int().positive().default(30_000),
  stepTimeoutMs: z.number().int().positive().default(15_000),
  screenshotOnFinish: z.boolean().default(true),
  screenshotOnStepFail: z.boolean().default(true),
  trace: z.boolean().default(false),
  /**
   * Record a lightweight WebM (small resolution keeps files small).
   * Default off — enable from dashboard / config.
   */
  video: z.boolean().default(false),
  /** Playwright device descriptor name, e.g. "iPhone 13" */
  device: z.string().optional(),
  /** Path to storageState JSON for authenticated sessions */
  storageState: z.string().optional(),
  viewport: z
    .object({
      width: z.number().int().positive().default(1280),
      height: z.number().int().positive().default(720),
    })
    .default({}),
});

export type PlaywrightEngineConfig = z.infer<typeof PlaywrightEngineConfigSchema>;

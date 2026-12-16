import { z } from 'zod';

export const EnvironmentNameSchema = z.enum([
  'development',
  'qa',
  'testing',
  'uat',
  'staging',
  'production',
  'custom',
]);
export type EnvironmentName = z.infer<typeof EnvironmentNameSchema>;

export const TestPrioritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export type TestPriority = z.infer<typeof TestPrioritySchema>;

export const AutomationStatusSchema = z.enum([
  'not_automated',
  'in_progress',
  'automated',
  'needs_update',
  'deprecated',
]);
export type AutomationStatus = z.infer<typeof AutomationStatusSchema>;

export const TestMetadataSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  platform: z.string().optional(),
  applicationId: z.string().optional(),
  environmentId: z.string().optional(),
  testType: z.string().optional(),
  priority: TestPrioritySchema.default('medium'),
  tags: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  externalIds: z.record(z.string()).default({}),
  expectedBehavior: z.string().optional(),
  automationStatus: AutomationStatusSchema.default('automated'),
  owner: z.string().optional(),
  sourcePath: z.string(),
});
export type TestMetadata = z.infer<typeof TestMetadataSchema>;

export const ProjectConfigSchema = z.object({
  name: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().optional(),
  defaultEnvironment: z.string().default('qa'),
  engines: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
});
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

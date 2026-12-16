import { z } from 'zod';
import { EvidenceArtifactRefSchema } from './evidence.js';

export const ExecutionStatusSchema = z.enum([
  'passed',
  'failed',
  'skipped',
  'blocked',
  'cancelled',
  'error',
  'passed_with_healing',
]);
export type ExecutionStatus = z.infer<typeof ExecutionStatusSchema>;

export const AssertionResultSchema = z.object({
  name: z.string(),
  passed: z.boolean(),
  expected: z.unknown().optional(),
  actual: z.unknown().optional(),
  message: z.string().optional(),
});
export type AssertionResult = z.infer<typeof AssertionResultSchema>;

export const StructuredErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  stack: z.string().optional(),
  category: z
    .enum([
      'application_defect',
      'automation_defect',
      'selector_failure',
      'infrastructure_failure',
      'network_failure',
      'test_data_failure',
      'environment_failure',
      'authentication_failure',
      'timing_issue',
      'flaky_behavior',
      'unknown',
    ])
    .default('unknown'),
  details: z.record(z.unknown()).default({}),
});
export type StructuredError = z.infer<typeof StructuredErrorSchema>;

export const HealingReportSchema = z.object({
  attempted: z.boolean(),
  succeeded: z.boolean(),
  level: z.number().int().min(0).max(4),
  originalSelector: z.string().optional(),
  recoveredSelector: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  evidenceIds: z.array(z.string()).default([]),
  notes: z.string().optional(),
});
export type HealingReport = z.infer<typeof HealingReportSchema>;

export const ExecuteTestRequestSchema = z.object({
  testId: z.string(),
  name: z.string(),
  sourcePath: z.string(),
  tags: z.array(z.string()).default([]),
  timeoutMs: z.number().int().positive().default(60_000),
  metadata: z.record(z.string()).default({}),
});
export type ExecuteTestRequest = z.infer<typeof ExecuteTestRequestSchema>;

export const EngineExecutionResultSchema = z.object({
  status: ExecutionStatusSchema,
  durationMs: z.number().nonnegative(),
  error: StructuredErrorSchema.optional(),
  assertions: z.array(AssertionResultSchema).default([]),
  evidence: z.array(EvidenceArtifactRefSchema).default([]),
  healing: HealingReportSchema.optional(),
  engine: z.object({
    id: z.string(),
    version: z.string(),
  }),
  metadata: z.record(z.string()).default({}),
});
export type EngineExecutionResult = z.infer<typeof EngineExecutionResultSchema>;

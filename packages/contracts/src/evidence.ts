import { z } from 'zod';

export const EvidenceKindSchema = z.enum([
  'screenshot',
  'video',
  'trace',
  'log',
  'network',
  'console',
  'api_exchange',
  'database_result',
  'device_log',
  'other',
]);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;

export const EvidenceArtifactRefSchema = z.object({
  id: z.string(),
  kind: EvidenceKindSchema,
  name: z.string(),
  contentType: z.string(),
  uri: z.string(),
  sizeBytes: z.number().nonnegative().optional(),
  redacted: z.boolean().default(false),
  metadata: z.record(z.string()).default({}),
});
export type EvidenceArtifactRef = z.infer<typeof EvidenceArtifactRefSchema>;

export const EvidenceOptionsSchema = z.object({
  includeScreenshots: z.boolean().default(true),
  includeVideos: z.boolean().default(false),
  includeTraces: z.boolean().default(false),
  includeLogs: z.boolean().default(true),
  redactSensitive: z.boolean().default(true),
});
export type EvidenceOptions = z.infer<typeof EvidenceOptionsSchema>;

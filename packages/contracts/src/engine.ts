import { z } from 'zod';
import type { ValidationResult } from './common.js';
import type { EvidenceArtifactRef, EvidenceOptions } from './evidence.js';
import type { EngineExecutionResult, ExecuteTestRequest } from './execution.js';

export const EnginePlatformSchema = z.enum(['web', 'api', 'database', 'mobile', 'desktop']);
export type EnginePlatform = z.infer<typeof EnginePlatformSchema>;

export const EngineCapabilitySchema = z.string().min(1);
export type EngineCapability = z.infer<typeof EngineCapabilitySchema>;

export const EngineCapabilitiesSchema = z.object({
  platform: EnginePlatformSchema,
  features: z.array(EngineCapabilitySchema),
  browsers: z.array(z.string()).optional(),
  databases: z.array(z.string()).optional(),
  operatingSystems: z.array(z.string()).optional(),
});
export type EngineCapabilities = z.infer<typeof EngineCapabilitiesSchema>;

export interface EngineSessionContext {
  readonly organizationId: string;
  readonly projectId: string;
  readonly environmentId: string;
  readonly workingDirectory: string;
  readonly config: Readonly<Record<string, unknown>>;
  readonly secrets?: Readonly<Record<string, string>>;
}

export interface EngineSession {
  execute(request: ExecuteTestRequest): Promise<EngineExecutionResult>;
  collectEvidence(options: EvidenceOptions): Promise<EvidenceArtifactRef[]>;
  dispose(): Promise<void>;
}

export interface AutomationEngine {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly platform: EnginePlatform;
  capabilities(): EngineCapabilities;
  validateConfig(config: unknown): ValidationResult;
  createSession(ctx: EngineSessionContext): Promise<EngineSession>;
}

export function engineSupports(capabilities: EngineCapabilities, feature: string): boolean {
  return capabilities.features.includes(feature);
}

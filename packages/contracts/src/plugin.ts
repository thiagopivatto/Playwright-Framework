import { z } from 'zod';
import { EnginePlatformSchema } from './engine.js';

export const CONTRACTS_VERSION = '1' as const;

export const PluginKindSchema = z.enum([
  'engine',
  'integration',
  'reporter',
  'ai-provider',
  'storage',
  'notifier',
  'auth-provider',
]);
export type PluginKind = z.infer<typeof PluginKindSchema>;

export const PluginManifestSchema = z.object({
  id: z.string().min(1),
  kind: PluginKindSchema,
  version: z.string().min(1),
  contractsVersion: z.literal(CONTRACTS_VERSION),
  displayName: z.string().min(1),
  entry: z.string().min(1),
  capabilities: z.array(z.string()).default([]),
  platform: EnginePlatformSchema.optional(),
  description: z.string().optional(),
});
export type PluginManifest = z.infer<typeof PluginManifestSchema>;

export interface PluginHost {
  readonly pluginId: string;
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, meta?: Record<string, unknown>): void;
  getConfig<T = Record<string, unknown>>(): T;
}

export interface UqePlugin {
  readonly manifest: PluginManifest;
  init(host: PluginHost): Promise<void>;
  start?(): Promise<void>;
  stop?(): Promise<void>;
  dispose(): Promise<void>;
}

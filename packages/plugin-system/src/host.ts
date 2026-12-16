import type { PluginHost } from '@uqe/contracts';
import { createLogger, type Logger } from '@uqe/shared';

export interface CreatePluginHostOptions {
  readonly pluginId: string;
  readonly config?: Record<string, unknown>;
  readonly logger?: Logger;
}

export function createPluginHost(options: CreatePluginHostOptions): PluginHost {
  const logger = options.logger ?? createLogger(`plugin:${options.pluginId}`);
  const config = options.config ?? {};

  return {
    pluginId: options.pluginId,
    log(level, message, meta) {
      logger[level](meta ?? {}, message);
    },
    getConfig<T = Record<string, unknown>>() {
      return config as T;
    },
  };
}

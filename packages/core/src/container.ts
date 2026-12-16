import { EngineRegistry } from '@uqe/engine-registry';
import { PluginRegistry } from '@uqe/plugin-system';
import { createLogger, type Logger } from '@uqe/shared';
import { LocalExecutor } from './local-executor.js';

/**
 * Lightweight composition root. Keeps Phase 3 free of a heavy DI framework
 * while preserving a single place to wire core services.
 */
export interface UqeCoreServices {
  readonly logger: Logger;
  readonly plugins: PluginRegistry;
  readonly engines: EngineRegistry;
  readonly executor: LocalExecutor;
}

export function createCoreServices(loggerName = 'uqe-core'): UqeCoreServices {
  const logger = createLogger(loggerName);
  const plugins = new PluginRegistry();
  const engines = new EngineRegistry();
  const executor = new LocalExecutor(engines);
  return { logger, plugins, engines, executor };
}

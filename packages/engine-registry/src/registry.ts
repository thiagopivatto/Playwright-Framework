import {
  engineSupports,
  type AutomationEngine,
  type EngineCapabilities,
  type EnginePlatform,
} from '@uqe/contracts';
import { UqeError, createLogger, type Result, err, ok } from '@uqe/shared';

export interface EngineSelectionCriteria {
  readonly platform?: EnginePlatform;
  readonly requiredCapabilities?: readonly string[];
  readonly engineId?: string;
}

export class EngineRegistry {
  private readonly engines = new Map<string, AutomationEngine>();
  private readonly logger = createLogger('engine-registry');

  register(engine: AutomationEngine): Result<void, UqeError> {
    if (this.engines.has(engine.id)) {
      return err(
        new UqeError({
          code: 'ENGINE_ERROR',
          message: `Engine '${engine.id}' is already registered`,
        }),
      );
    }

    const caps = engine.capabilities();
    if (caps.platform !== engine.platform) {
      return err(
        new UqeError({
          code: 'ENGINE_ERROR',
          message: `Engine '${engine.id}' platform mismatch between property and capabilities()`,
          details: { property: engine.platform, capabilities: caps.platform },
        }),
      );
    }

    this.engines.set(engine.id, engine);
    this.logger.info(
      { engineId: engine.id, platform: engine.platform, version: engine.version },
      'Engine registered',
    );
    return ok(undefined);
  }

  unregister(engineId: string): Result<void, UqeError> {
    if (!this.engines.delete(engineId)) {
      return err(
        new UqeError({ code: 'NOT_FOUND', message: `Engine '${engineId}' is not registered` }),
      );
    }
    return ok(undefined);
  }

  get(engineId: string): AutomationEngine | undefined {
    return this.engines.get(engineId);
  }

  list(platform?: EnginePlatform): readonly AutomationEngine[] {
    const all = [...this.engines.values()];
    return platform ? all.filter((engine) => engine.platform === platform) : all;
  }

  capabilities(engineId: string): Result<EngineCapabilities, UqeError> {
    const engine = this.engines.get(engineId);
    if (!engine) {
      return err(
        new UqeError({ code: 'NOT_FOUND', message: `Engine '${engineId}' is not registered` }),
      );
    }
    return ok(engine.capabilities());
  }

  /**
   * Selects an engine by explicit id or by platform + required capabilities.
   */
  select(criteria: EngineSelectionCriteria): Result<AutomationEngine, UqeError> {
    if (criteria.engineId) {
      const engine = this.engines.get(criteria.engineId);
      if (!engine) {
        return err(
          new UqeError({
            code: 'NOT_FOUND',
            message: `Engine '${criteria.engineId}' is not registered`,
          }),
        );
      }
      const missing = this.missingCapabilities(engine, criteria.requiredCapabilities ?? []);
      if (missing.length > 0) {
        return err(
          new UqeError({
            code: 'CAPABILITY_NOT_SUPPORTED',
            message: `Engine '${engine.id}' is missing required capabilities`,
            details: { missing },
          }),
        );
      }
      return ok(engine);
    }

    const candidates = this.list(criteria.platform).filter((engine) => {
      const missing = this.missingCapabilities(engine, criteria.requiredCapabilities ?? []);
      return missing.length === 0;
    });

    if (candidates.length === 0) {
      return err(
        new UqeError({
          code: 'NOT_FOUND',
          message: 'No registered engine matches the selection criteria',
          details: { ...criteria },
        }),
      );
    }

    const selected = candidates[0];
    if (!selected) {
      return err(
        new UqeError({
          code: 'NOT_FOUND',
          message: 'No registered engine matches the selection criteria',
          details: { ...criteria },
        }),
      );
    }

    return ok(selected);
  }

  private missingCapabilities(
    engine: AutomationEngine,
    required: readonly string[],
  ): string[] {
    const caps = engine.capabilities();
    return required.filter((feature) => !engineSupports(caps, feature));
  }
}

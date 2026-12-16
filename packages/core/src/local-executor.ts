import type {
  EngineExecutionResult,
  EngineSessionContext,
  ExecuteTestRequest,
} from '@uqe/contracts';
import { EngineRegistry, type EngineSelectionCriteria } from '@uqe/engine-registry';
import { UqeError, createId, createLogger, type Result, err, ok } from '@uqe/shared';

export interface LocalExecutionRequest {
  readonly selection: EngineSelectionCriteria;
  readonly session: EngineSessionContext;
  readonly test: ExecuteTestRequest;
}

export interface LocalExecutionOutcome {
  readonly executionId: string;
  readonly result: EngineExecutionResult;
}

/**
 * Runs a single test through a registered engine using the unified contracts.
 * This is the local/dev control path; remote workers will reuse the same result model.
 */
export class LocalExecutor {
  private readonly logger = createLogger('local-executor');

  constructor(private readonly engines: EngineRegistry) {}

  async execute(request: LocalExecutionRequest): Promise<Result<LocalExecutionOutcome, UqeError>> {
    const executionId = createId();
    const selected = this.engines.select(request.selection);
    if (!selected.ok) {
      return selected;
    }

    const engine = selected.value;
    const configValidation = engine.validateConfig(request.session.config);
    if (!configValidation.valid) {
      return err(
        new UqeError({
          code: 'VALIDATION_ERROR',
          message: `Engine '${engine.id}' rejected session configuration`,
          details: { issues: configValidation.issues },
        }),
      );
    }

    this.logger.info(
      { executionId, engineId: engine.id, testId: request.test.testId },
      'Starting local execution',
    );

    let session;
    try {
      session = await engine.createSession(request.session);
    } catch (cause) {
      return err(
        new UqeError({
          code: 'ENGINE_ERROR',
          message: `Engine '${engine.id}' failed to create session`,
          cause,
        }),
      );
    }

    try {
      const result = await session.execute(request.test);
      this.logger.info(
        { executionId, engineId: engine.id, status: result.status, durationMs: result.durationMs },
        'Local execution completed',
      );
      return ok({ executionId, result });
    } catch (cause) {
      return err(
        new UqeError({
          code: 'ENGINE_ERROR',
          message: `Engine '${engine.id}' failed during execute`,
          cause,
        }),
      );
    } finally {
      try {
        await session.dispose();
      } catch (disposeError) {
        this.logger.warn(
          { executionId, err: disposeError },
          'Engine session dispose failed',
        );
      }
    }
  }
}

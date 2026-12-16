import type {
  EngineExecutionResult,
  EngineSessionContext,
  ExecuteTestRequest,
} from '@uqe/contracts';
import { EngineRegistry, type EngineSelectionCriteria } from '@uqe/engine-registry';
import { UqeError, createId, createLogger, type Result, err, ok } from '@uqe/shared';
import { classifyFailure } from './failure-classifier.js';
import { appendExecutionHistory, toHistoryRecord } from './history-store.js';
import {
  DEFAULT_RETRY_POLICY,
  shouldRetry,
  type RetryPolicy,
} from './smart-retry.js';

export interface LocalExecutionRequest {
  readonly selection: EngineSelectionCriteria;
  readonly session: EngineSessionContext;
  readonly test: ExecuteTestRequest;
  readonly retry?: Partial<RetryPolicy>;
}

export interface LocalExecutionOutcome {
  readonly executionId: string;
  readonly result: EngineExecutionResult;
  readonly attempts: number;
  readonly failureClass?: string;
}

/**
 * Runs a single test through a registered engine using the unified contracts.
 * Supports smart retry for flaky/network failures only.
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

    const policy: RetryPolicy = {
      ...DEFAULT_RETRY_POLICY,
      ...request.retry,
    };

    this.logger.info(
      { executionId, engineId: engine.id, testId: request.test.testId, maxRetries: policy.maxRetries },
      'Starting local execution',
    );

    let attempt = 0;
    let lastResult: EngineExecutionResult | undefined;

    while (true) {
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
        lastResult = result;
        const classification = classifyFailure(result);

        if (!shouldRetry(result, attempt, policy)) {
          this.logger.info(
            {
              executionId,
              engineId: engine.id,
              status: result.status,
              durationMs: result.durationMs,
              attempts: attempt + 1,
              failureClass: classification.class,
            },
            'Local execution completed',
          );

          try {
            await appendExecutionHistory(
              request.session.workingDirectory,
              toHistoryRecord({
                executionId,
                engineId: engine.id,
                testId: request.test.testId,
                testName: request.test.name,
                workingDirectory: request.session.workingDirectory,
                result: {
                  ...result,
                  metadata: {
                    ...result.metadata,
                    attempts: String(attempt + 1),
                    failureClass: classification.class,
                  },
                },
              }),
            );
          } catch (historyError) {
            this.logger.warn({ executionId, err: historyError }, 'Failed to append execution history');
          }

          return ok({
            executionId,
            result: {
              ...result,
              metadata: {
                ...result.metadata,
                attempts: String(attempt + 1),
                failureClass: classification.class,
              },
            },
            attempts: attempt + 1,
            failureClass: classification.class,
          });
        }

        this.logger.warn(
          { executionId, attempt: attempt + 1, failureClass: classification.class },
          'Flaky failure — retrying',
        );
        attempt += 1;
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

    // Unreachable, but satisfies TS control flow if lastResult were used
    void lastResult;
  }
}

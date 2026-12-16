import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  type EngineExecutionResult,
  type EngineSession,
  type EngineSessionContext,
  type EvidenceArtifactRef,
  type EvidenceOptions,
  type ExecuteTestRequest,
} from '@uqe/contracts';
import { createId, createLogger } from '@uqe/shared';
import { createDatabaseAdapter, type DatabaseAdapter } from './adapters.js';
import type { DatabaseEngineConfig } from './config.js';
import { resolveDriver } from './config.js';
import { assertSqlAllowed } from './sql-guard.js';

export class DatabaseEngineSession implements EngineSession {
  private readonly logger = createLogger('engine-database');
  private readonly evidenceDir: string;
  private readonly collected: EvidenceArtifactRef[] = [];
  private adapter: DatabaseAdapter | undefined;

  constructor(
    private readonly ctx: EngineSessionContext,
    private readonly config: DatabaseEngineConfig,
  ) {
    this.evidenceDir = path.join(ctx.workingDirectory, '.uqe', 'evidence', createId());
  }

  async start(): Promise<void> {
    await mkdir(this.evidenceDir, { recursive: true });
    this.adapter = await createDatabaseAdapter(this.config, this.ctx.workingDirectory);
    this.logger.info({ driver: this.adapter.driver }, 'Database session started');
  }

  async execute(request: ExecuteTestRequest): Promise<EngineExecutionResult> {
    const started = Date.now();
    const sql = (request.metadata['query'] ?? request.metadata['sql'] ?? 'SELECT 1 AS ok').trim();
    const expectMinRows = Number(request.metadata['expectMinRows'] ?? '1');
    const expectMaxRows =
      request.metadata['expectMaxRows'] !== undefined
        ? Number(request.metadata['expectMaxRows'])
        : undefined;
    const allowWrite =
      request.metadata['allowWrite'] === 'true' ||
      request.metadata['allowWrite'] === '1' ||
      this.config.allowWrite;

    if (!this.adapter) {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'DB_SESSION_NOT_STARTED',
          message: 'Database session was not started',
          category: 'infrastructure_failure',
          details: {},
        },
        assertions: [],
        evidence: [],
        engine: { id: 'database', version: '0.1.0' },
        metadata: {},
      };
    }

    try {
      assertSqlAllowed(sql, allowWrite, {
        ...(this.config.allowedSchemas.length > 0
          ? { allowedSchemas: this.config.allowedSchemas }
          : {}),
      });
      const result = await this.adapter.query(sql);
      const limitedRows = result.rows.slice(0, this.config.maxRows);

      const evidencePath = path.join(this.evidenceDir, `${request.testId}-query.json`);
      await writeFile(
        evidencePath,
        JSON.stringify(
          {
            driver: this.adapter.driver,
            sql,
            columns: result.columns,
            rowCount: result.rowCount,
            rows: limitedRows,
            truncated: result.rows.length > limitedRows.length,
          },
          null,
          2,
        ),
        'utf8',
      );
      this.collected.push({
        id: createId(),
        kind: 'database_result',
        name: path.basename(evidencePath),
        contentType: 'application/json',
        uri: evidencePath,
        redacted: false,
        metadata: { driver: this.adapter.driver },
      });

      const minOk = result.rowCount >= expectMinRows;
      const maxOk = expectMaxRows === undefined || result.rowCount <= expectMaxRows;
      const passed = minOk && maxOk;

      return {
        status: passed ? 'passed' : 'failed',
        durationMs: Date.now() - started,
        assertions: [
          {
            name: 'min-row-count',
            passed: minOk,
            expected: expectMinRows,
            actual: result.rowCount,
          },
          ...(expectMaxRows !== undefined
            ? [
                {
                  name: 'max-row-count',
                  passed: maxOk,
                  expected: expectMaxRows,
                  actual: result.rowCount,
                },
              ]
            : []),
        ],
        evidence: [...this.collected],
        engine: { id: 'database', version: '0.1.0' },
        metadata: {
          driver: this.adapter.driver,
          rowCount: String(result.rowCount),
        },
        ...(passed
          ? {}
          : {
              error: {
                code: 'DB_ASSERTION_FAILED',
                message: `Row count ${result.rowCount} outside expected bounds`,
                category: 'application_defect' as const,
                details: {
                  expectMinRows,
                  ...(expectMaxRows !== undefined ? { expectMaxRows } : {}),
                },
              },
            }),
      };
    } catch (cause) {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'DB_QUERY_FAILED',
          message: cause instanceof Error ? cause.message : String(cause),
          category: 'infrastructure_failure',
          details: {
            driver: resolveDriver(this.config),
            sql,
          },
          ...(cause instanceof Error && cause.stack ? { stack: cause.stack } : {}),
        },
        assertions: [],
        evidence: [...this.collected],
        engine: { id: 'database', version: '0.1.0' },
        metadata: {},
      };
    }
  }

  async collectEvidence(_options: EvidenceOptions): Promise<EvidenceArtifactRef[]> {
    return [...this.collected];
  }

  async dispose(): Promise<void> {
    if (this.adapter) {
      await this.adapter.dispose();
      this.adapter = undefined;
    }
  }
}

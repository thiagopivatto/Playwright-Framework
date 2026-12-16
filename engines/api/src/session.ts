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
import type { ApiEngineConfig } from './config.js';

function joinUrl(baseUrl: string, requestPath: string): string {
  if (/^https?:\/\//i.test(requestPath)) {
    return requestPath;
  }
  const base = baseUrl.replace(/\/$/, '');
  const suffix = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
  return `${base}${suffix}`;
}

export class ApiEngineSession implements EngineSession {
  private readonly logger = createLogger('engine-api');
  private readonly evidenceDir: string;
  private readonly collected: EvidenceArtifactRef[] = [];

  constructor(
    ctx: EngineSessionContext,
    private readonly config: ApiEngineConfig,
  ) {
    this.evidenceDir = path.join(ctx.workingDirectory, '.uqe', 'evidence', createId());
  }

  async start(): Promise<void> {
    await mkdir(this.evidenceDir, { recursive: true });
  }

  async execute(request: ExecuteTestRequest): Promise<EngineExecutionResult> {
    const started = Date.now();
    const method = (request.metadata['method'] ?? 'GET').toUpperCase();
    const requestPath = request.metadata['path'] ?? '/';
    const expectStatus = Number(request.metadata['expectStatus'] ?? '200');
    const bodyText = request.metadata['body'];

    if (!this.config.baseUrl && !/^https?:\/\//i.test(requestPath)) {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'API_BASE_URL_MISSING',
          message: 'API baseUrl is not configured',
          category: 'environment_failure',
          details: {},
        },
        assertions: [],
        evidence: [],
        engine: { id: 'api', version: '0.1.0' },
        metadata: {},
      };
    }

    const url = joinUrl(this.config.baseUrl ?? '', requestPath);
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...this.config.defaultHeaders,
    };

    if (this.config.bearerToken) {
      headers['authorization'] = `Bearer ${this.config.bearerToken}`;
    }
    if (this.config.apiKeyHeader && this.config.apiKeyValue) {
      headers[this.config.apiKeyHeader] = this.config.apiKeyValue;
    }
    if (bodyText) {
      headers['content-type'] = headers['content-type'] ?? 'application/json';
    }

    this.logger.info({ method, url }, 'Sending API request');

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
      const response = await fetch(url, {
        method,
        headers,
        signal: controller.signal,
        ...(bodyText !== undefined ? { body: bodyText } : {}),
      });
      clearTimeout(timer);

      const responseText = await response.text();
      let responseJson: unknown;
      try {
        responseJson = JSON.parse(responseText) as unknown;
      } catch {
        responseJson = undefined;
      }

      const exchangePath = path.join(this.evidenceDir, `${request.testId}-exchange.json`);
      await writeFile(
        exchangePath,
        JSON.stringify(
          {
            request: { method, url, headers: redactHeaders(headers), body: bodyText ?? null },
            response: {
              status: response.status,
              headers: Object.fromEntries(response.headers.entries()),
              body: responseJson ?? responseText,
            },
          },
          null,
          2,
        ),
        'utf8',
      );
      this.collected.push({
        id: createId(),
        kind: 'api_exchange',
        name: path.basename(exchangePath),
        contentType: 'application/json',
        uri: exchangePath,
        redacted: true,
        metadata: {},
      });

      const statusOk = response.status === expectStatus;
      const jsonOk = responseJson !== undefined || response.status === 204;

      return {
        status: statusOk ? 'passed' : 'failed',
        durationMs: Date.now() - started,
        assertions: [
          {
            name: 'status-code',
            passed: statusOk,
            expected: expectStatus,
            actual: response.status,
          },
          {
            name: 'response-body-parseable',
            passed: jsonOk,
            expected: 'json or empty',
            actual: responseJson !== undefined ? 'json' : 'text',
          },
        ],
        evidence: [...this.collected],
        engine: { id: 'api', version: '0.1.0' },
        metadata: {
          url,
          method,
          status: String(response.status),
        },
        ...(statusOk
          ? {}
          : {
              error: {
                code: 'API_ASSERTION_FAILED',
                message: `Expected status ${expectStatus}, got ${response.status}`,
                category: 'application_defect' as const,
                details: { url, method },
              },
            }),
      };
    } catch (cause) {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'API_REQUEST_FAILED',
          message: cause instanceof Error ? cause.message : String(cause),
          category: 'network_failure',
          details: { url, method },
          ...(cause instanceof Error && cause.stack ? { stack: cause.stack } : {}),
        },
        assertions: [],
        evidence: [...this.collected],
        engine: { id: 'api', version: '0.1.0' },
        metadata: {},
      };
    }
  }

  async collectEvidence(_options: EvidenceOptions): Promise<EvidenceArtifactRef[]> {
    return [...this.collected];
  }

  async dispose(): Promise<void> {
    // no persistent connections
  }
}

function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const redacted: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (/authorization|api[_-]?key|token|secret|cookie/i.test(key)) {
      redacted[key] = '[REDACTED]';
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}

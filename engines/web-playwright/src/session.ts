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
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from 'playwright';
import type { PlaywrightEngineConfig } from './config.js';

export class PlaywrightEngineSession implements EngineSession {
  private readonly logger = createLogger('engine-web-playwright');
  private browser: Browser | undefined;
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private readonly evidenceDir: string;
  private readonly collected: EvidenceArtifactRef[] = [];

  constructor(ctx: EngineSessionContext, private readonly config: PlaywrightEngineConfig) {
    this.evidenceDir = path.join(ctx.workingDirectory, '.uqe', 'evidence', createId());
  }

  async start(): Promise<void> {
    await mkdir(this.evidenceDir, { recursive: true });
    const launcher =
      this.config.browser === 'firefox'
        ? firefox
        : this.config.browser === 'webkit'
          ? webkit
          : chromium;

    this.browser = await launcher.launch({ headless: this.config.headless });
    this.context = await this.browser.newContext({
      viewport: this.config.viewport,
      ...(this.config.baseUrl ? { baseURL: this.config.baseUrl } : {}),
    });

    if (this.config.trace) {
      await this.context.tracing.start({ screenshots: true, snapshots: true });
    }

    this.page = await this.context.newPage();
    this.page.setDefaultNavigationTimeout(this.config.navigationTimeoutMs);
  }

  async execute(request: ExecuteTestRequest): Promise<EngineExecutionResult> {
    const started = Date.now();
    if (!this.page) {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'SESSION_NOT_STARTED',
          message: 'Playwright session was not started',
          category: 'automation_defect',
          details: {},
        },
        assertions: [],
        evidence: [],
        engine: { id: 'playwright', version: '0.1.0' },
        metadata: {},
      };
    }

    const targetUrl =
      request.metadata['url'] ??
      this.config.baseUrl ??
      'https://example.com/';

    try {
      this.logger.info({ testId: request.testId, targetUrl }, 'Navigating');
      const response = await this.page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      const status = response?.status() ?? 0;
      const title = await this.page.title();
      const passed = status >= 200 && status < 400 && title.length > 0;

      if (this.config.screenshotOnFinish) {
        await this.captureScreenshot(`${request.testId}-final.png`);
      }

      if (this.config.trace && this.context) {
        const tracePath = path.join(this.evidenceDir, `${request.testId}.zip`);
        await this.context.tracing.stop({ path: tracePath });
        this.collected.push({
          id: createId(),
          kind: 'trace',
          name: path.basename(tracePath),
          contentType: 'application/zip',
          uri: tracePath,
          redacted: false,
          metadata: {},
        });
      }

      return {
        status: passed ? 'passed' : 'failed',
        durationMs: Date.now() - started,
        assertions: [
          {
            name: 'http-status-ok',
            passed: status >= 200 && status < 400,
            expected: '2xx/3xx',
            actual: status,
          },
          {
            name: 'document-title-present',
            passed: title.length > 0,
            expected: 'non-empty title',
            actual: title,
          },
        ],
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.1.0' },
        metadata: {
          sourcePath: request.sourcePath,
          targetUrl,
          title,
          browser: this.config.browser,
        },
        ...(passed
          ? {}
          : {
              error: {
                code: 'NAVIGATION_ASSERTION_FAILED',
                message: `Navigation checks failed for ${targetUrl}`,
                category: 'application_defect' as const,
                details: { status, title },
              },
            }),
      };
    } catch (cause) {
      if (this.config.screenshotOnFinish && this.page) {
        try {
          await this.captureScreenshot(`${request.testId}-error.png`);
        } catch {
          // best-effort evidence
        }
      }

      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'PLAYWRIGHT_EXECUTION_ERROR',
          message: cause instanceof Error ? cause.message : String(cause),
          stack: cause instanceof Error ? cause.stack : undefined,
          category: 'automation_defect',
          details: {},
        },
        assertions: [],
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.1.0' },
        metadata: { sourcePath: request.sourcePath },
      };
    }
  }

  async collectEvidence(_options: EvidenceOptions): Promise<EvidenceArtifactRef[]> {
    return [...this.collected];
  }

  async dispose(): Promise<void> {
    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.page = undefined;
    this.context = undefined;
    this.browser = undefined;
  }

  private async captureScreenshot(fileName: string): Promise<void> {
    if (!this.page) return;
    const filePath = path.join(this.evidenceDir, fileName);
    await this.page.screenshot({ path: filePath, fullPage: true });
    const metaPath = `${filePath}.json`;
    await writeFile(
      metaPath,
      JSON.stringify({ capturedAt: new Date().toISOString(), fileName }, null, 2),
      'utf8',
    );
    this.collected.push({
      id: createId(),
      kind: 'screenshot',
      name: fileName,
      contentType: 'image/png',
      uri: filePath,
      redacted: false,
      metadata: {},
    });
  }
}

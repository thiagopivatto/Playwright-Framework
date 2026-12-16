import { mkdir, readdir, rename, writeFile } from 'node:fs/promises';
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
  devices,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type FrameLocator,
  type Page,
} from 'playwright';
import type { PlaywrightEngineConfig } from './config.js';

export class PlaywrightEngineSession implements EngineSession {
  private readonly logger = createLogger('engine-web-playwright');
  private browser: Browser | undefined;
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private frame: FrameLocator | undefined;
  private readonly evidenceDir: string;
  private readonly collected: EvidenceArtifactRef[] = [];
  private readonly workingDirectory: string;

  constructor(ctx: EngineSessionContext, private readonly config: PlaywrightEngineConfig) {
    this.workingDirectory = ctx.workingDirectory;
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

    const device =
      this.config.device && devices[this.config.device]
        ? devices[this.config.device]
        : undefined;

    // Compact video (640×360) keeps WebM relatively light while still useful.
    const videoSize = { width: 640, height: 360 };
    this.context = await this.browser.newContext({
      ...(device ?? { viewport: this.config.viewport }),
      ...(this.config.baseUrl ? { baseURL: this.config.baseUrl } : {}),
      ...(this.config.storageState ? { storageState: this.config.storageState } : {}),
      ...(this.config.video
        ? {
            recordVideo: {
              dir: this.evidenceDir,
              size: videoSize,
            },
          }
        : {}),
    });

    if (this.config.trace) {
      await this.context.tracing.start({ screenshots: true, snapshots: true });
    }

    this.page = await this.context.newPage();
    this.page.setDefaultNavigationTimeout(this.config.navigationTimeoutMs);
    this.page.setDefaultTimeout(this.config.stepTimeoutMs);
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
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: {},
      };
    }

    if (request.metadata['nlSteps']) {
      return this.executeNl(request, started);
    }

    if (request.metadata['visualName']) {
      return this.executeVisual(request, started);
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
        try {
          await this.captureScreenshot(`${request.testId}-final.png`);
        } catch (screenshotError) {
          this.logger.warn({ err: screenshotError }, 'Screenshot capture failed (non-fatal)');
        }
      }

      await this.stopTrace(request.testId);
      await this.collectVideo(request.testId);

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
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: {
          sourcePath: request.sourcePath,
          targetUrl,
          title,
          browser: this.config.browser,
          ...(this.config.device ? { device: this.config.device } : {}),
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
      await this.stopTrace(request.testId).catch(() => undefined);
      await this.collectVideo(request.testId);

      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'PLAYWRIGHT_EXECUTION_ERROR',
          message: cause instanceof Error ? cause.message : String(cause),
          category: 'automation_defect',
          details: {},
          ...(cause instanceof Error && cause.stack ? { stack: cause.stack } : {}),
        },
        assertions: [],
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: { sourcePath: request.sourcePath },
      };
    }
  }

  async collectEvidence(_options: EvidenceOptions): Promise<EvidenceArtifactRef[]> {
    return [...this.collected];
  }

  async dispose(): Promise<void> {
    await this.page?.close().catch(() => undefined);
    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.page = undefined;
    this.context = undefined;
    this.browser = undefined;
    this.frame = undefined;
  }

  /** Finalize compact WebM into evidence (call before returning execute result). */
  private async collectVideo(testId: string): Promise<void> {
    if (!this.config.video) return;
    try {
      const video = this.page?.video();
      await this.page?.close().catch(() => undefined);
      this.page = undefined;
      let dest = path.join(this.evidenceDir, `${testId}.webm`);
      if (video) {
        const src = await video.path().catch(() => undefined);
        if (src) {
          try {
            await rename(src, dest);
          } catch {
            dest = src;
          }
        }
      } else {
        // Fallback: pick newest webm in evidence dir after close
        await this.context?.close().catch(() => undefined);
        this.context = undefined;
        const files = await readdir(this.evidenceDir).catch(() => [] as string[]);
        const webm = files.filter((f) => f.endsWith('.webm')).sort().at(-1);
        if (!webm) return;
        dest = path.join(this.evidenceDir, webm);
      }
      this.collected.push({
        id: createId(),
        kind: 'video',
        name: path.basename(dest),
        contentType: 'video/webm',
        uri: dest,
        redacted: false,
        metadata: { compact: 'true', size: '640x360' },
      });
    } catch (cause) {
      this.logger.warn({ err: cause }, 'Video capture failed (non-fatal)');
    }
  }

  private scope() {
    return this.frame ?? this.page!;
  }

  private async executeNl(
    request: ExecuteTestRequest,
    started: number,
  ): Promise<EngineExecutionResult> {
    const page = this.page!;
    let steps: Array<Record<string, string>> = [];
    try {
      steps = JSON.parse(request.metadata['nlSteps'] ?? '[]') as Array<Record<string, string>>;
    } catch {
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'NL_STEPS_INVALID',
          message: 'nlSteps metadata must be JSON',
          category: 'automation_defect',
          details: {},
        },
        assertions: [],
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: {},
      };
    }

    const assertions: Array<{
      name: string;
      passed: boolean;
      expected?: unknown;
      actual?: unknown;
      durationMs?: number;
      screenshotUri?: string;
    }> = [];

    try {
      for (const [index, step] of steps.entries()) {
        const kind = step['kind'] ?? 'unknown';
        const name = `nl-${index + 1}-${kind}`;
        const stepStarted = Date.now();
        let screenshotUri: string | undefined;

        try {
          if (kind === 'open') {
            const target = step['path'] ?? '/';
            const url =
              /^https?:\/\//i.test(target) || !this.config.baseUrl
                ? target
                : new URL(target, this.config.baseUrl).toString();
            const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
            assertions.push({
              name,
              passed: (response?.status() ?? 500) < 400,
              expected: '<400',
              actual: response?.status(),
              durationMs: Date.now() - stepStarted,
            });
          } else if (kind === 'click') {
            await this.scope()
              .getByText(step['text'] ?? '', { exact: false })
              .first()
              .click({ timeout: this.config.stepTimeoutMs });
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'hover') {
            await this.scope()
              .getByText(step['text'] ?? '', { exact: false })
              .first()
              .hover({ timeout: this.config.stepTimeoutMs });
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'fill') {
            const field = step['field'] ?? '';
            const value = step['value'] ?? '';
            const labeled = this.scope().getByLabel(field);
            if ((await labeled.count()) > 0) {
              await labeled.first().fill(value);
            } else {
              await this.scope().getByPlaceholder(field).first().fill(value);
            }
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'select') {
            const field = step['field'] ?? '';
            const value = step['value'] ?? '';
            await this.scope().getByLabel(field).first().selectOption(value);
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'upload') {
            await this.scope()
              .getByLabel(step['field'] ?? '')
              .first()
              .setInputFiles(step['file'] ?? '');
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'press') {
            await page.keyboard.press(step['key'] ?? 'Enter');
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'scroll') {
            const direction = step['direction'] ?? 'down';
            await page.evaluate(
              (d) => {
                const g = globalThis as unknown as {
                  scrollTo: (x: number, y: number) => void;
                  scrollBy: (x: number, y: number) => void;
                  document: { body: { scrollHeight: number } };
                };
                if (d === 'top') g.scrollTo(0, 0);
                else if (d === 'bottom') g.scrollTo(0, g.document.body.scrollHeight);
                else g.scrollBy(0, d === 'up' ? -400 : 400);
              },
              direction,
            );
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'wait') {
            if (step['ms']) {
              await page.waitForTimeout(Number(step['ms']));
            } else {
              await this.scope()
                .getByText(step['text'] ?? '', { exact: false })
                .first()
                .waitFor({ state: 'visible', timeout: this.config.stepTimeoutMs });
            }
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'within_iframe') {
            const nameAttr = step['name'] ?? '';
            this.frame = page.frameLocator(
              `iframe[name="${nameAttr}"], iframe#${nameAttr}, iframe[title="${nameAttr}"]`,
            );
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'expect_url') {
            const ok = page.url().includes(step['contains'] ?? '');
            assertions.push({
              name,
              passed: ok,
              expected: step['contains'],
              actual: page.url(),
              durationMs: Date.now() - stepStarted,
            });
          } else if (kind === 'expect_title') {
            const title = await page.title();
            const ok = title.includes(step['contains'] ?? '');
            assertions.push({
              name,
              passed: ok,
              expected: step['contains'],
              actual: title,
              durationMs: Date.now() - stepStarted,
            });
          } else if (kind === 'expect_text') {
            const locator = this.scope()
              .getByText(step['text'] ?? '', { exact: false })
              .first();
            await locator.waitFor({ state: 'visible', timeout: this.config.stepTimeoutMs });
            assertions.push({ name, passed: true, durationMs: Date.now() - stepStarted });
          } else if (kind === 'expect_accessible') {
            // Lightweight a11y smoke: missing alt on images + empty buttons
            const issues = await page.evaluate(() => {
              const doc = (globalThis as unknown as { document: {
                querySelectorAll: (sel: string) => ArrayLike<{
                  getAttribute: (n: string) => string | null;
                  textContent: string | null;
                }>;
              } }).document;
              const problems: string[] = [];
              const images = Array.from(doc.querySelectorAll('img'));
              images.forEach((img, i) => {
                if (!img.getAttribute('alt') && !img.getAttribute('aria-label')) {
                  problems.push(`img[${i}] missing alt`);
                }
              });
              const buttons = Array.from(doc.querySelectorAll('button'));
              buttons.forEach((btn, i) => {
                const text = (btn.textContent ?? '').trim();
                const label = btn.getAttribute('aria-label');
                if (!text && !label) problems.push(`button[${i}] missing accessible name`);
              });
              return problems.slice(0, 20);
            });
            assertions.push({
              name,
              passed: issues.length === 0,
              expected: '0 a11y issues',
              actual: issues.length === 0 ? 'ok' : issues.join('; '),
              durationMs: Date.now() - stepStarted,
            });
          } else if (kind === 'unknown') {
            assertions.push({
              name,
              passed: false,
              expected: 'supported step',
              actual: step['raw'],
              durationMs: Date.now() - stepStarted,
            });
          } else {
            assertions.push({
              name,
              passed: false,
              expected: 'supported web step',
              actual: kind,
              durationMs: Date.now() - stepStarted,
            });
          }

          if (assertions[assertions.length - 1] && !assertions[assertions.length - 1]!.passed) {
            if (this.config.screenshotOnStepFail) {
              screenshotUri = await this.captureScreenshot(`${request.testId}-step-${index + 1}.png`);
              assertions[assertions.length - 1]!.screenshotUri = screenshotUri;
            }
          }
        } catch (stepError) {
          if (this.config.screenshotOnStepFail) {
            screenshotUri = await this.captureScreenshot(`${request.testId}-step-${index + 1}.png`);
          }
          assertions.push({
            name,
            passed: false,
            expected: 'no throw',
            actual: stepError instanceof Error ? stepError.message : String(stepError),
            durationMs: Date.now() - stepStarted,
            ...(screenshotUri ? { screenshotUri } : {}),
          });
        }
      }

      if (this.config.screenshotOnFinish) {
        try {
          await this.captureScreenshot(`${request.testId}-final.png`);
        } catch {
          // non-fatal
        }
      }

      await this.stopTrace(request.testId);
      await this.collectVideo(request.testId);

      const timelinePath = await this.writeTimeline(request, assertions, started);
      const passed = assertions.every((a) => a.passed);
      return {
        status: passed ? 'passed' : 'failed',
        durationMs: Date.now() - started,
        assertions,
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: {
          mode: 'nl',
          steps: String(steps.length),
          ...(timelinePath ? { timelineHtml: timelinePath } : {}),
        },
        ...(passed
          ? {}
          : {
              error: {
                code: 'NL_ASSERTION_FAILED',
                message: 'One or more NL steps failed',
                category: 'application_defect' as const,
                details: {},
              },
            }),
      };
    } catch (cause) {
      try {
        await this.captureScreenshot(`${request.testId}-error.png`);
      } catch {
        // ignore
      }
      await this.collectVideo(request.testId);
      return {
        status: 'error',
        durationMs: Date.now() - started,
        error: {
          code: 'NL_EXECUTION_ERROR',
          message: cause instanceof Error ? cause.message : String(cause),
          category: 'automation_defect',
          details: {},
        },
        assertions,
        evidence: [...this.collected],
        engine: { id: 'playwright', version: '0.2.0' },
        metadata: { mode: 'nl' },
      };
    }
  }

  private async executeVisual(
    request: ExecuteTestRequest,
    started: number,
  ): Promise<EngineExecutionResult> {
    const page = this.page!;
    const targetUrl =
      request.metadata['url'] ?? this.config.baseUrl ?? 'https://example.com/';
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    const png = await page.screenshot({ fullPage: true });
    const name = request.metadata['visualName'] ?? request.testId;
    const update = request.metadata['updateBaseline'] === 'true';

    // Lazy import to avoid hard dependency cycles
    const { compareScreenshots } = await import('@uqe/core');
    const result = await compareScreenshots(this.workingDirectory, name, png, {
      updateBaseline: update,
    });

    if (result.diffPath) {
      this.collected.push({
        id: createId(),
        kind: 'log',
        name: path.basename(result.diffPath),
        contentType: 'text/plain',
        uri: result.diffPath,
        redacted: false,
        metadata: {},
      });
    }

    return {
      status: result.matched ? 'passed' : 'failed',
      durationMs: Date.now() - started,
      assertions: [
        {
          name: 'visual-match',
          passed: result.matched,
          expected: 'match baseline',
          actual: result.reason,
        },
      ],
      evidence: [...this.collected],
      engine: { id: 'playwright', version: '0.2.0' },
      metadata: {
        baselinePath: result.baselinePath,
        actualPath: result.actualPath,
        mismatchRatio: String(result.mismatchRatio),
      },
      ...(result.matched
        ? {}
        : {
            error: {
              code: 'VISUAL_DIFF_FAILED',
              message: result.reason,
              category: 'application_defect' as const,
              details: { mismatchRatio: result.mismatchRatio },
            },
          }),
    };
  }

  private async writeTimeline(
    request: ExecuteTestRequest,
    assertions: Array<{
      name: string;
      passed: boolean;
      expected?: unknown;
      actual?: unknown;
      durationMs?: number;
      screenshotUri?: string;
    }>,
    started: number,
  ): Promise<string | undefined> {
    try {
      const { writeStepTimelineHtml } = await import('@uqe/core');
      const steps = assertions.map((a, index) => ({
        index: index + 1,
        name: a.name,
        kind: a.name.replace(/^nl-\d+-/, ''),
        passed: a.passed,
        ...(a.durationMs != null ? { durationMs: a.durationMs } : {}),
        ...(a.expected !== undefined ? { expected: a.expected } : {}),
        ...(a.actual !== undefined ? { actual: a.actual } : {}),
        ...(a.screenshotUri ? { screenshotUri: a.screenshotUri } : {}),
      }));
      const written = await writeStepTimelineHtml(this.workingDirectory, {
        testId: request.testId,
        testName: request.name,
        generatedAt: new Date().toISOString(),
        status: assertions.every((a) => a.passed) ? 'passed' : 'failed',
        steps,
      });
      void started;
      this.collected.push({
        id: createId(),
        kind: 'other',
        name: path.basename(written.htmlPath),
        contentType: 'text/html',
        uri: written.htmlPath,
        redacted: false,
        metadata: {},
      });
      return written.htmlPath;
    } catch {
      return undefined;
    }
  }

  private async stopTrace(testId: string): Promise<void> {
    if (!this.config.trace || !this.context) return;
    const tracePath = path.join(this.evidenceDir, `${testId}.zip`);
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

  private async captureScreenshot(fileName: string): Promise<string> {
    if (!this.page) return '';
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
    return filePath;
  }
}

import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPlaywrightWebEngine } from './engine.js';

describe('PlaywrightWebEngine', () => {
  const engine = createPlaywrightWebEngine();

  it('advertises web capabilities', () => {
    const caps = engine.capabilities();
    expect(caps.platform).toBe('web');
    expect(caps.features).toContain('web.screenshot');
    expect(caps.browsers).toContain('chromium');
  });

  it('validates configuration', () => {
    expect(engine.validateConfig({ browser: 'chromium', headless: true }).valid).toBe(true);
    expect(engine.validateConfig({ browser: 'netscape' }).valid).toBe(false);
  });
});

describe('PlaywrightWebEngine live navigation', () => {
  it('navigates example.com and collects a screenshot', async () => {
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-pw-'));
    const engine = createPlaywrightWebEngine();
    const session = await engine.createSession({
      organizationId: 'org_demo',
      projectId: 'proj_demo',
      environmentId: 'qa',
      workingDirectory,
      config: {
        browser: 'chromium',
        headless: true,
        baseUrl: 'https://example.com/',
        screenshotOnFinish: true,
      },
    });

    try {
      const result = await session.execute({
        testId: 'nav-example',
        name: 'Navigate example.com',
        sourcePath: 'examples/web/example.navigation.ts',
        tags: ['smoke', 'web'],
        timeoutMs: 60_000,
        metadata: { url: 'https://example.com/' },
      });

      expect(result.status).toBe('passed');
      expect(result.evidence.some((item) => item.kind === 'screenshot')).toBe(true);
      expect(result.assertions.every((assertion) => assertion.passed)).toBe(true);
    } finally {
      await session.dispose();
    }
  }, 90_000);
});

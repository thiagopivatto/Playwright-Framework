import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPlaywrightWebEngine } from '@uqe/engine-web-playwright';
import { loadTargets } from '../helpers/load-config.js';

describe('web smoke', () => {
  it('opens the configured site and checks title + HTTP status', async () => {
    const { webUrl, config } = await loadTargets();
    const target = webUrl ?? 'https://example.com/';
    const workingDirectory = await mkdtemp(path.join(os.tmpdir(), 'uqe-web-'));

    const engine = createPlaywrightWebEngine();
    const session = await engine.createSession({
      organizationId: 'local',
      projectId: config.project.slug ?? 'local',
      environmentId: config.activeEnvironment,
      workingDirectory,
      config: {
        ...(config.engines['playwright'] ?? {}),
        baseUrl: target,
        headless: true,
        screenshotOnFinish: true,
      },
    });

    try {
      const result = await session.execute({
        testId: 'web-smoke',
        name: 'Configured site loads',
        sourcePath: 'tests/web/smoke.test.ts',
        tags: ['web', 'smoke'],
        timeoutMs: 60_000,
        metadata: { url: target },
      });

      expect(result.status).toBe('passed');
      expect(result.assertions.every((item) => item.passed)).toBe(true);
      expect(result.evidence.some((item) => item.kind === 'screenshot')).toBe(true);
    } finally {
      await session.dispose();
    }
  }, 90_000);
});

import { describe, expect, it } from 'vitest';
import { CONTRACTS_VERSION, PluginManifestSchema } from './plugin.js';
import { engineSupports } from './engine.js';
import { EngineExecutionResultSchema } from './execution.js';

describe('PluginManifestSchema', () => {
  it('accepts a valid engine manifest', () => {
    const parsed = PluginManifestSchema.parse({
      id: '@uqe/engine-web-playwright',
      kind: 'engine',
      version: '0.1.0',
      contractsVersion: CONTRACTS_VERSION,
      displayName: 'Playwright',
      entry: './dist/index.js',
      capabilities: ['web.browser.chromium'],
      platform: 'web',
    });
    expect(parsed.id).toBe('@uqe/engine-web-playwright');
  });

  it('rejects incompatible contracts version', () => {
    const result = PluginManifestSchema.safeParse({
      id: 'x',
      kind: 'engine',
      version: '1.0.0',
      contractsVersion: '999',
      displayName: 'X',
      entry: './index.js',
    });
    expect(result.success).toBe(false);
  });
});

describe('engineSupports', () => {
  it('checks advertised features', () => {
    expect(
      engineSupports(
        { platform: 'web', features: ['web.screenshot', 'web.trace'] },
        'web.trace',
      ),
    ).toBe(true);
    expect(
      engineSupports({ platform: 'web', features: ['web.screenshot'] }, 'web.video'),
    ).toBe(false);
  });
});

describe('EngineExecutionResultSchema', () => {
  it('parses a passed result', () => {
    const result = EngineExecutionResultSchema.parse({
      status: 'passed',
      durationMs: 120,
      engine: { id: 'playwright', version: '0.1.0' },
    });
    expect(result.status).toBe('passed');
    expect(result.assertions).toEqual([]);
  });

  it('allows passed_with_healing', () => {
    const result = EngineExecutionResultSchema.parse({
      status: 'passed_with_healing',
      durationMs: 200,
      healing: { attempted: true, succeeded: true, level: 2 },
      engine: { id: 'playwright', version: '0.1.0' },
    });
    expect(result.healing?.succeeded).toBe(true);
  });
});

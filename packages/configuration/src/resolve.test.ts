import { describe, expect, it } from 'vitest';
import { parseConfigText } from './parse.js';
import { resolveConfig } from './resolve.js';

describe('resolveConfig', () => {
  it('returns framework defaults when no layers provided', () => {
    const result = resolveConfig({ env: {} });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.config.defaultEngine).toBe('playwright');
    expect(result.value.config.activeEnvironment).toBe('local');
    expect(result.value.config.ai.enabled).toBe(false);
    expect(result.value.sources).toEqual(['framework-defaults']);
  });

  it('applies precedence: project file overridden by env and CLI', () => {
    const result = resolveConfig({
      projectFile: {
        defaultEngine: 'selenium',
        ai: { enabled: true, selfHealingLevel: 1 },
      },
      env: {
        UQE_DEFAULT_ENGINE: 'cypress',
        UQE_AI_ENABLED: 'false',
      },
      cliFlags: {
        defaultEngine: 'playwright',
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.config.defaultEngine).toBe('playwright');
    expect(result.value.config.ai.enabled).toBe(false);
    expect(result.value.sources).toContain('cli-flags');
    expect(result.value.sources).toContain('environment-variables');
  });

  it('fails with actionable validation errors', () => {
    const result = resolveConfig({
      env: {},
      cliFlags: {
        ai: { selfHealingLevel: 99 },
      },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.message).toContain('Configuration validation failed');
  });
});

describe('parseConfigText', () => {
  it('parses YAML project config', () => {
    const result = parseConfigText(`
defaultEngine: playwright
project:
  name: Demo
  slug: demo
`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value['defaultEngine']).toBe('playwright');
  });

  it('parses JSON project config', () => {
    const result = parseConfigText('{"defaultEngine":"api"}', 'json');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value['defaultEngine']).toBe('api');
  });
});

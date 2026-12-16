import { describe, expect, it } from 'vitest';
import { assertPathInside, isPathInside } from './paths.js';
import { redactSensitive, redactSensitiveString } from './redact.js';

describe('redactSensitive', () => {
  it('redacts bearer tokens in strings', () => {
    expect(redactSensitiveString('Authorization Bearer abcdefghijklmnop')).toContain('[REDACTED]');
  });

  it('redacts sensitive object keys', () => {
    const out = redactSensitive({
      password: 'secret',
      apiKey: 'xyz',
      name: 'ok',
    });
    expect(out.password).toBe('[REDACTED]');
    expect(out.apiKey).toBe('[REDACTED]');
    expect(out.name).toBe('ok');
  });
});

describe('assertPathInside', () => {
  it('allows nested paths', () => {
    const root = 'C:\\uqe\\.uqe\\evidence';
    expect(isPathInside(root, 'run1\\shot.png')).toBe(true);
  });

  it('blocks traversal', () => {
    expect(() => assertPathInside('/tmp/uqe', '../etc/passwd')).toThrow(/escapes/i);
  });
});

import { describe, expect, it } from 'vitest';
import { err, isErr, isOk, map, ok, unwrap } from './result.js';

describe('Result', () => {
  it('creates ok and err variants', () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
    expect(err('boom')).toEqual({ ok: false, error: 'boom' });
  });

  it('narrows with type guards', () => {
    const success = ok('yes');
    const failure = err(new Error('no'));
    expect(isOk(success)).toBe(true);
    expect(isErr(failure)).toBe(true);
  });

  it('unwraps ok values and throws on err', () => {
    expect(unwrap(ok(1))).toBe(1);
    expect(() => unwrap(err(new Error('fail')))).toThrow('fail');
  });

  it('maps over ok values', () => {
    expect(map(ok(2), (n) => n * 3)).toEqual(ok(6));
    expect(map(err('x'), (n: number) => n * 3)).toEqual(err('x'));
  });
});

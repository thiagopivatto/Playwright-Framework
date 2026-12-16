import { describe, expect, it } from 'vitest';
import { createId, isEntityId } from './ids.js';

describe('ids', () => {
  it('creates ULID identifiers', () => {
    const id = createId();
    expect(id).toHaveLength(26);
    expect(isEntityId(id)).toBe(true);
  });

  it('rejects invalid identifiers', () => {
    expect(isEntityId('not-an-id')).toBe(false);
    expect(isEntityId('')).toBe(false);
  });
});

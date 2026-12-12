import { describe, expect, it } from 'vitest';
import { isDuplicateKey } from '../../src/db/errors.js';

describe('isDuplicateKey', () => {
  it('recognises the mongo 11000 error', () => {
    expect(isDuplicateKey({ code: 11000 })).toBe(true);
  });

  it('ignores unrelated failures', () => {
    expect(isDuplicateKey(new Error('network'))).toBe(false);
    expect(isDuplicateKey({ code: 121 })).toBe(false);
    expect(isDuplicateKey(null)).toBe(false);
    expect(isDuplicateKey(undefined)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { parseBet } from '../../src/services/gambling/bets.js';
import { UserError } from '../../src/types/errors.js';

const limits = { minBet: 10, maxBet: 500 };

describe('parseBet', () => {
  it('accepts integers inside the limits', () => {
    expect(parseBet('100', 1000, limits)).toBe(100);
    expect(parseBet(' 250 ', 1000, limits)).toBe(250);
  });

  it('supports all and half, capped by maxBet', () => {
    expect(parseBet('all', 10_000, limits)).toBe(500);
    expect(parseBet('half', 101, limits)).toBe(50);
  });

  it('rejects malformed amounts', () => {
    for (const bad of ['', '1.5', '1e3', 'ten', '0', '-5', '10k']) {
      expect(() => parseBet(bad, 1000, limits), bad).toThrow(UserError);
    }
  });

  it('reports localized min/max errors', () => {
    expect(() => parseBet('5', 1000, limits)).toThrowError(/gambling\.error\.bet\.min/);
    expect(() => parseBet('501', 1000, limits)).toThrowError(/gambling\.error\.bet\.max/);
  });
});

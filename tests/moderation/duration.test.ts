import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from '../../src/services/moderation/duration.js';

describe('parseDuration', () => {
  it('parses single units', () => {
    expect(parseDuration('30s')).toBe(30_000);
    expect(parseDuration('10m')).toBe(600_000);
    expect(parseDuration('2h')).toBe(7_200_000);
    expect(parseDuration('1d')).toBe(86_400_000);
    expect(parseDuration('1w')).toBe(604_800_000);
  });

  it('parses compound and messy input', () => {
    expect(parseDuration('1d12h')).toBe(86_400_000 + 43_200_000);
    expect(parseDuration(' 2H ')).toBe(7_200_000);
    expect(parseDuration('1h 30m')).toBe(5_400_000);
  });

  it('rejects garbage, leftovers, zero, and negatives', () => {
    for (const bad of ['', 'abc', '10', '10x', '10mfoo', '0m', '-5m', 'm10', '1.5h']) {
      expect(parseDuration(bad), bad).toBeNull();
    }
  });
});

describe('formatDuration', () => {
  it('renders compact human units', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(5_400_000)).toBe('1h 30m');
    expect(formatDuration(90_000)).toBe('1m 30s');
    expect(formatDuration(86_400_000)).toBe('1d');
  });

  it('round-trips through parseDuration', () => {
    for (const input of ['45s', '10m', '2h', '3d']) {
      expect(formatDuration(parseDuration(input) ?? 0)).toBe(input);
    }
    expect(formatDuration(parseDuration('1w') ?? 0)).toBe('7d');
  });
});

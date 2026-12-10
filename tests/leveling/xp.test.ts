import { describe, expect, it } from 'vitest';
import {
  cumulativeXpForLevel,
  levelFromXp,
  multiplierFor,
  roleRewardsFor,
  xpToNext,
} from '../../src/services/leveling/xp.js';

describe('xp curve', () => {
  it('starts at 100 XP and grows quadratically', () => {
    expect(xpToNext(0)).toBe(100);
    expect(xpToNext(1)).toBe(155);
    expect(xpToNext(10)).toBe(1100);
  });

  it('derives level and in-level progress from total xp', () => {
    expect(levelFromXp(0)).toEqual({ level: 0, intoLevel: 0, needed: 100 });
    expect(levelFromXp(99)).toEqual({ level: 0, intoLevel: 99, needed: 100 });
    expect(levelFromXp(100)).toEqual({ level: 1, intoLevel: 0, needed: 155 });
    expect(levelFromXp(255).level).toBe(2);
  });

  it('cumulative xp matches the inverse of levelFromXp', () => {
    for (const level of [0, 1, 2, 5, 12]) {
      expect(levelFromXp(cumulativeXpForLevel(level)).level).toBe(level);
    }
  });

  it('ignores negative and fractional totals safely', () => {
    expect(levelFromXp(-50).level).toBe(0);
    expect(levelFromXp(100.9).intoLevel).toBe(0);
  });
});

describe('role multipliers', () => {
  const multipliers = [
    { roleId: 'a', multiplier: 1.5 },
    { roleId: 'b', multiplier: 2 },
    { roleId: 'c', multiplier: 10 },
  ];

  it('uses the highest matching multiplier, not the sum', () => {
    expect(multiplierFor(['a', 'b'], multipliers)).toBe(2);
    expect(multiplierFor(['a'], multipliers)).toBe(1.5);
    expect(multiplierFor([], multipliers)).toBe(1);
  });

  it('caps multipliers at 3x', () => {
    expect(multiplierFor(['c'], multipliers)).toBe(3);
  });
});

describe('role rewards', () => {
  const rewards = [
    { level: 10, roleId: 'ten' },
    { level: 5, roleId: 'five' },
    { level: 20, roleId: 'twenty' },
  ];

  it('returns reached rewards sorted ascending', () => {
    expect(roleRewardsFor(rewards, 12).map((r) => r.roleId)).toEqual(['five', 'ten']);
    expect(roleRewardsFor(rewards, 0)).toEqual([]);
  });
});

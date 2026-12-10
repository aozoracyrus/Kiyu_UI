import type { RoleMultiplier, RoleReward } from '../../config/defaults.js';

export const MAX_MULTIPLIER = 3;

/** XP required to advance from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  return 5 * level * level + 50 * level + 100;
}

export interface LevelInfo {
  level: number;
  intoLevel: number;
  needed: number;
}

/** Derive level and in-level progress from total XP. */
export function levelFromXp(totalXp: number): LevelInfo {
  const xp = Math.max(0, Math.trunc(totalXp));
  let level = 0;
  let remaining = xp;
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level += 1;
  }
  return { level, intoLevel: remaining, needed: xpToNext(level) };
}

/** Total XP needed to reach `level` (XP at the start of that level). */
export function cumulativeXpForLevel(level: number): number {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpToNext(l);
  return total;
}

/** Highest matching role multiplier (not stacked), capped at 3.0. */
export function multiplierFor(roleIds: readonly string[], multipliers: readonly RoleMultiplier[]): number {
  let best = 1;
  for (const m of multipliers) {
    if (roleIds.includes(m.roleId) && m.multiplier > best) best = m.multiplier;
  }
  return Math.min(MAX_MULTIPLIER, best);
}

/** Rewards whose required level is reached, sorted by level ascending. */
export function roleRewardsFor(rewards: readonly RoleReward[], level: number): RoleReward[] {
  return rewards.filter((r) => r.level <= level).sort((a, b) => a.level - b.level);
}

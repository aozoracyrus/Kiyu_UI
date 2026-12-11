import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/services/gambling/rng.js';
import {
  GIVEAWAY_MAX_MS,
  GIVEAWAY_MIN_MS,
  drawRerollWinners,
  isValidGiveawayDuration,
  pickWinners,
} from '../../src/services/giveaway/giveawayService.js';
import giveaway from '../../src/commands/utility/giveaway.js';

const entries = Array.from({ length: 25 }, (_, i) => `user-${i}`);

describe('giveaway winner draw', () => {
  it('picks distinct winners from the entry pool', () => {
    const winners = pickWinners(entries, 3, seededRng(7));
    expect(winners).toHaveLength(3);
    expect(new Set(winners).size).toBe(3);
    for (const id of winners) expect(entries).toContain(id);
  });

  it('caps winners at the number of entries', () => {
    expect(pickWinners(['a', 'b'], 5, seededRng(1))).toHaveLength(2);
  });

  it('deduplicates rows that hold the same user', () => {
    expect(pickWinners(['a', 'a', 'b', 'b'], 4, seededRng(2)).sort()).toEqual(['a', 'b']);
  });

  it('returns nothing for empty pools or non-positive counts', () => {
    expect(pickWinners([], 3)).toEqual([]);
    expect(pickWinners(entries, 0)).toEqual([]);
  });

  it('is deterministic for a fixed seed', () => {
    expect(pickWinners(entries, 5, seededRng(42))).toEqual(pickWinners(entries, 5, seededRng(42)));
  });
});

describe('giveaway reroll draw', () => {
  it('prefers users who have not won yet', () => {
    const winners = drawRerollWinners(['a', 'b', 'c', 'd'], ['a', 'b'], 2, seededRng(3));
    expect(winners.sort()).toEqual(['c', 'd']);
  });

  it('tops up from previous winners when fresh entries run out', () => {
    const winners = drawRerollWinners(['a', 'b', 'c'], ['a', 'b'], 2, seededRng(4));
    expect(winners).toHaveLength(2);
    expect(new Set(winners).size).toBe(2);
    expect(winners).toContain('c');
  });

  it('never returns more winners than entries', () => {
    expect(drawRerollWinners(['a'], ['a'], 3, seededRng(5))).toEqual(['a']);
  });
});

describe('giveaway duration bounds', () => {
  it('accepts the documented window', () => {
    expect(isValidGiveawayDuration(GIVEAWAY_MIN_MS)).toBe(true);
    expect(isValidGiveawayDuration(GIVEAWAY_MAX_MS)).toBe(true);
    expect(isValidGiveawayDuration(60 * 60 * 1000)).toBe(true);
  });

  it('rejects missing, too short and too long values', () => {
    expect(isValidGiveawayDuration(null)).toBe(false);
    expect(isValidGiveawayDuration(GIVEAWAY_MIN_MS - 1)).toBe(false);
    expect(isValidGiveawayDuration(GIVEAWAY_MAX_MS + 1)).toBe(false);
  });
});

describe('/giveaway command shape', () => {
  it('exposes create, end, reroll and list subcommands', () => {
    const json = giveaway.data.toJSON();
    const subs = (json.options ?? []).filter((o) => o.type === 1).map((o) => o.name);
    expect(subs.sort()).toEqual(['create', 'end', 'list', 'reroll']);
  });

  it('requires prize and duration to create a giveaway', () => {
    const json = giveaway.data.toJSON();
    const create = (json.options ?? []).find((o) => o.name === 'create') as
      | { options?: { name: string; type: number; required?: boolean }[] }
      | undefined;
    const required = (create?.options ?? [])
      .filter((o) => o.type === 3 && o.required)
      .map((o) => o.name);
    expect(required.sort()).toEqual(['duration', 'prize']);
  });
});

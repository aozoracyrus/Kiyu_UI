import { describe, expect, it } from 'vitest';
import { planSync } from '../../src/core/commandSync.js';

const local = ['balance', 'blackjack', 'say', 'slots', 'stick'];

describe('command sync plan', () => {
  it('does nothing when Discord already has every command', () => {
    const plan = planSync(local, [...local]);
    expect(plan.deploy).toBe(false);
    expect(plan.missing).toEqual([]);
    expect(plan.stale).toEqual([]);
  });

  it('deploys when a new command is missing on Discord', () => {
    const plan = planSync(local, ['balance', 'blackjack', 'slots']);
    expect(plan.deploy).toBe(true);
    expect(plan.missing).toEqual(['say', 'stick']);
  });

  it('deploys when Discord still has a removed command', () => {
    const plan = planSync(['balance'], ['balance', 'oldcoinflip']);
    expect(plan.deploy).toBe(true);
    expect(plan.stale).toEqual(['oldcoinflip']);
  });
});

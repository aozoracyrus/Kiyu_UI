import { describe, expect, it } from 'vitest';
import { seededRng, type Rng } from '../../src/services/gambling/rng.js';
import { spin } from '../../src/services/gambling/slots/engine.js';
import { COINFLIP_WIN_MULTIPLIER, flipCoin } from '../../src/services/gambling/coinflip.js';
import {
  createDeck,
  handValue,
  isBlackjack,
  settle,
  type Card,
} from '../../src/services/gambling/blackjack/engine.js';

const card = (rank: Card['rank'], suit: Card['suit'] = 'spade'): Card => ({ rank, suit });

function fixedRng(rolls: number[]): Rng {
  let index = 0;
  return {
    int: () => rolls[index++ % rolls.length] ?? 1,
    float: () => 0,
    shuffle: <T>(items: readonly T[]) => [...items],
  };
}

describe('slots RTP', () => {
  it('returns close to the designed ~93.7% over 200k spins', () => {
    const rng = seededRng(12345);
    const bet = 100;
    let staked = 0;
    let paid = 0;
    for (let i = 0; i < 200_000; i++) {
      const result = spin(bet, rng);
      staked += bet;
      paid += result.payout;
    }
    const rtp = paid / staked;
    expect(rtp).toBeGreaterThan(0.9);
    expect(rtp).toBeLessThan(0.97);
  });

  it('pays the pair multiplier for exactly two matching reels', () => {
    const result = spin(100, fixedRng([24, 24, 25]));
    expect(result.kind).toBe('pair');
    expect(result.multiplier).toBe(1.8);
    expect(result.payout).toBe(180);
  });

  it('three sevens is a jackpot paying 100x', () => {
    const result = spin(10, fixedRng([91, 91, 91]));
    expect(result.kind).toBe('jackpot');
    expect(result.multiplier).toBe(100);
    expect(result.payout).toBe(1000);
  });

  it('pays the triple multiplier for three of a kind', () => {
    const result = spin(100, fixedRng([1, 1, 1]));
    expect(result.kind).toBe('triple');
    expect(result.multiplier).toBe(3);
    expect(result.payout).toBe(300);
  });
});

describe('coinflip RTP', () => {
  it('pays 1.9x on a win, for a 95% RTP', () => {
    const rng = seededRng(42);
    let staked = 0;
    let paid = 0;
    for (let i = 0; i < 100_000; i++) {
      const result = flipCoin('heads', 100, rng);
      staked += 100;
      paid += result.payout;
    }
    expect(paid / staked).toBeCloseTo(COINFLIP_WIN_MULTIPLIER / 2, 2);
  });
});

describe('blackjack engine', () => {
  it('counts aces as 11 then downgrades to 1', () => {
    expect(handValue([card('A'), card('K')])).toEqual({ total: 21, soft: true });
    expect(handValue([card('A'), card('A'), card('9')]).total).toBe(21);
    expect(handValue([card('A'), card('A'), card('9'), card('5')]).total).toBe(16);
  });

  it('detects natural blackjack only on two cards', () => {
    expect(isBlackjack([card('A'), card('Q')])).toBe(true);
    expect(isBlackjack([card('7'), card('7'), card('7')])).toBe(false);
  });

  it('pays a natural 3:2', () => {
    const result = settle(100, [card('A'), card('K')], [card('9'), card('7')]);
    expect(result.outcome).toBe('blackjack');
    expect(result.net).toBe(150);
    expect(result.payout).toBe(250);
  });

  it('pushes equal totals and loses to dealer blackjack', () => {
    expect(settle(100, [card('10'), card('8')], [card('9'), card('9')]).outcome).toBe('push');
    expect(settle(100, [card('10'), card('8')], [card('A'), card('K')]).outcome).toBe('loss');
  });

  it('settles busts and dealer busts', () => {
    expect(settle(100, [card('10'), card('6'), card('9')], [card('9'), card('7')]).outcome).toBe('bust');
    expect(settle(100, [card('10'), card('8')], [card('10'), card('6'), card('9')]).outcome).toBe('dealer-bust');
  });

  it('builds a 52-card deck', () => {
    expect(createDeck(seededRng(1))).toHaveLength(52);
  });
});

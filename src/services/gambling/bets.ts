import { UserError } from '../../types/errors.js';

export interface BetLimits {
  minBet: number;
  maxBet: number;
}

/**
 * Parse a bet string: an integer, `all`, or `half`.
 * `all` is capped at maxBet; `half` is floor(balance/2). Rejects NaN/float/<=0/out-of-range.
 */
export function parseBet(input: string, balance: number, limits: BetLimits): number {
  const raw = input.trim().toLowerCase();
  if (!raw) throw new UserError('gambling.error.bet.invalid');

  let amount: number;
  if (raw === 'all') {
    amount = Math.min(balance, limits.maxBet);
  } else if (raw === 'half') {
    amount = Math.floor(balance / 2);
  } else {
    if (!/^\d+$/.test(raw)) throw new UserError('gambling.error.bet.invalid');
    amount = Number(raw);
  }

  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
    throw new UserError('gambling.error.bet.invalid');
  }
  if (amount < limits.minBet) {
    throw new UserError('gambling.error.bet.min', { min: limits.minBet });
  }
  if (amount > limits.maxBet) {
    throw new UserError('gambling.error.bet.max', { max: limits.maxBet });
  }
  return amount;
}

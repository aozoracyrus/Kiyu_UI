import type { Rng } from './rng.js';

export type CoinSide = 'heads' | 'tails';

export interface CoinflipResult {
  side: CoinSide;
  pick: CoinSide;
  won: boolean;
  payout: number;
  net: number;
}

/** Win multiplier slightly under 2x → ~5% house edge (RTP ≈ 0.95). */
export const COINFLIP_WIN_MULTIPLIER = 1.9;

export function flipCoin(pick: CoinSide, bet: number, rng: Rng): CoinflipResult {
  const side: CoinSide = rng.int(0, 1) === 0 ? 'heads' : 'tails';
  const won = side === pick;
  const payout = won ? Math.floor(bet * COINFLIP_WIN_MULTIPLIER) : 0;
  return { side, pick, won, payout, net: payout - bet };
}

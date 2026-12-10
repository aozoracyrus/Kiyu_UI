export type GameId = 'coinflip' | 'slots' | 'blackjack';

export interface BetRequest {
  guildId: string;
  userId: string;
  amount: number;
  game: GameId;
}

export interface GameResult {
  game: GameId;
  bet: number;
  /** Gross amount returned to the player (stake included). 0 on a total loss. */
  payout: number;
  /** payout - bet. */
  net: number;
  detail: string;
}

export function toResult(game: GameId, bet: number, payout: number, detail: string): GameResult {
  return { game, bet, payout, net: payout - bet, detail };
}

import type { Card } from './engine.js';

export type BjStatus = 'awaiting' | 'settled';

export interface BjGame {
  id: string;
  guildId: string;
  channelId: string;
  userId: string;
  /** Original bet (the amount of one double-down step). */
  bet: number;
  /** Current escrow — grows to 2×bet after a double-down. */
  stake: number;
  doubled: boolean;
  deck: Card[];
  player: Card[];
  dealer: Card[];
  status: BjStatus;
  pendingBetId: string;
  createdAt: number;
  timeoutAt: number;
}

export class BlackjackStore {
  private readonly games = new Map<string, BjGame>();
  private seq = 0;

  create(input: Omit<BjGame, 'id' | 'createdAt' | 'status' | 'timeoutAt'>): BjGame {
    this.seq += 1;
    const id = `${Date.now().toString(36)}${this.seq.toString(36)}`;
    const game: BjGame = {
      ...input,
      id,
      status: 'awaiting',
      createdAt: Date.now(),
      timeoutAt: Date.now(),
    };
    this.games.set(id, game);
    return game;
  }

  get(id: string): BjGame | undefined {
    return this.games.get(id);
  }

  delete(id: string): void {
    this.games.delete(id);
  }

  /** Drop stale finished games so the map cannot grow forever. */
  prune(now = Date.now()): void {
    for (const [id, game] of this.games) {
      if (game.status === 'settled' || now - game.createdAt > 10 * 60_000) this.games.delete(id);
    }
  }
}

export const blackjackStore = new BlackjackStore();

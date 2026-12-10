import type { Rng } from '../rng.js';

export type Suit = 'spade' | 'heart' | 'diamond' | 'club';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  rank: Rank;
  suit: Suit;
}

const SUITS: Suit[] = ['spade', 'heart', 'diamond', 'club'];
const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function createDeck(rng: Rng): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
  return rng.shuffle(deck);
}

function rankValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

export interface HandValue {
  total: number;
  soft: boolean;
}

export function handValue(cards: readonly Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 'A') aces += 1;
    else total += rankValue(card.rank);
  }
  total += aces * 11;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 && total <= 21 };
}

export function isBlackjack(cards: readonly Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

/** Dealer hits below 17 and stands on all 17s, including soft 17. */
export function dealerShouldHit(cards: readonly Card[]): boolean {
  return handValue(cards).total < 17;
}

export type Outcome = 'blackjack' | 'win' | 'dealer-bust' | 'push' | 'bust' | 'loss';

export interface Settlement {
  outcome: Outcome;
  payout: number;
  net: number;
}

/** Settle a completed round. `stake` is the true escrow (doubled stakes included). */
export function settle(stake: number, player: readonly Card[], dealer: readonly Card[]): Settlement {
  const playerTotal = handValue(player).total;
  const dealerTotal = handValue(dealer).total;
  const playerBJ = isBlackjack(player);
  const dealerBJ = isBlackjack(dealer);

  if (playerBJ && dealerBJ) return { outcome: 'push', payout: stake, net: 0 };
  if (playerBJ) {
    const bonus = Math.floor(stake * 1.5);
    return { outcome: 'blackjack', payout: stake + bonus, net: bonus };
  }
  if (dealerBJ) return { outcome: 'loss', payout: 0, net: -stake };
  if (playerTotal > 21) return { outcome: 'bust', payout: 0, net: -stake };
  if (dealerTotal > 21) return { outcome: 'dealer-bust', payout: stake * 2, net: stake };
  if (playerTotal > dealerTotal) return { outcome: 'win', payout: stake * 2, net: stake };
  if (playerTotal === dealerTotal) return { outcome: 'push', payout: stake, net: 0 };
  return { outcome: 'loss', payout: 0, net: -stake };
}

import type { Rng } from '../rng.js';
import { PAIR_MULTIPLIER, SLOT_SYMBOLS, SYMBOL_BY_ID, TOTAL_WEIGHT, type SlotSymbolId } from './constants.js';

export type SlotKind = 'jackpot' | 'triple' | 'pair' | 'loss';

export interface SlotResult {
  reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId];
  kind: SlotKind;
  multiplier: number;
  payout: number;
  net: number;
}

function pickSymbol(rng: Rng): SlotSymbolId {
  let roll = rng.int(1, TOTAL_WEIGHT);
  for (const symbol of SLOT_SYMBOLS) {
    roll -= symbol.weight;
    if (roll <= 0) return symbol.id;
  }
  return SLOT_SYMBOLS[0]!.id;
}

/**
 * Pure slot engine. Three independent weighted reels.
 * - three of a kind → symbol triple multiplier
 * - exactly two of a kind → PAIR_MULTIPLIER
 * - else → 0
 */
export function spin(bet: number, rng: Rng): SlotResult {
  const reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId] = [
    pickSymbol(rng),
    pickSymbol(rng),
    pickSymbol(rng),
  ];

  const [a, b, c] = reels;
  let kind: SlotKind = 'loss';
  let multiplier = 0;

  if (a === b && b === c) {
    kind = a === 'seven' ? 'jackpot' : 'triple';
    multiplier = SYMBOL_BY_ID[a].tripleMultiplier;
  } else if (a === b || b === c || a === c) {
    kind = 'pair';
    multiplier = PAIR_MULTIPLIER;
  }

  const payout = multiplier > 0 ? Math.floor(bet * multiplier) : 0;
  return { reels, kind, multiplier, payout, net: payout - bet };
}

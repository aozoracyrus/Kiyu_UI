import type { EmojiName } from '../../../ui/theme.js';

export type SlotSymbolId =
  | 'cherry'
  | 'lemon'
  | 'orange'
  | 'watermelon'
  | 'bell'
  | 'star'
  | 'gem'
  | 'seven';

export interface SlotSymbol {
  id: SlotSymbolId;
  emoji: EmojiName;
  weight: number;
  tripleMultiplier: number;
}

/** Order matters for rendering and priority. RTP is validated by tests/gambling/rtp.test.ts. */
export const SLOT_SYMBOLS: SlotSymbol[] = [
  { id: 'cherry', emoji: 'cherry', weight: 24, tripleMultiplier: 3 },
  { id: 'lemon', emoji: 'lemon', weight: 20, tripleMultiplier: 4 },
  { id: 'orange', emoji: 'orange', weight: 16, tripleMultiplier: 5 },
  { id: 'watermelon', emoji: 'watermelon', weight: 12, tripleMultiplier: 8 },
  { id: 'bell', emoji: 'bell', weight: 9, tripleMultiplier: 12 },
  { id: 'star', emoji: 'star', weight: 6, tripleMultiplier: 20 },
  { id: 'gem', emoji: 'gem', weight: 3, tripleMultiplier: 50 },
  { id: 'seven', emoji: 'seven', weight: 1, tripleMultiplier: 100 },
];

/** Any two matching symbols pay this multiplier (stake included). */
export const PAIR_MULTIPLIER = 1.8;

export const TOTAL_WEIGHT = SLOT_SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

export const SYMBOL_BY_ID: Record<SlotSymbolId, SlotSymbol> = SLOT_SYMBOLS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<SlotSymbolId, SlotSymbol>,
);

export const CARD_SUITS = ['spade', 'heart', 'diamond', 'club'] as const;
export type CardSuit = (typeof CARD_SUITS)[number];

export const CARD_RANKS = ['a', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'j', 'q', 'k'] as const;
export type CardRank = (typeof CARD_RANKS)[number];

export type CardEmojiName = `card_${CardSuit}_${CardRank}`;

const UNICODE_BASE: Record<CardSuit, number> = {
  spade: 0x1f0a1,
  heart: 0x1f0b1,
  diamond: 0x1f0c1,
  club: 0x1f0d1,
};

const UNICODE_OFFSET: Record<CardRank, number> = {
  a: 0,
  '2': 1,
  '3': 2,
  '4': 3,
  '5': 4,
  '6': 5,
  '7': 6,
  '8': 7,
  '9': 8,
  '10': 9,
  j: 10,
  q: 12,
  k: 13,
};

export function cardEmojiName(suit: CardSuit, rank: CardRank): CardEmojiName {
  return `card_${suit}_${rank}`;
}

export function cardUnicode(suit: CardSuit, rank: CardRank): string {
  return String.fromCodePoint(UNICODE_BASE[suit] + UNICODE_OFFSET[rank]);
}

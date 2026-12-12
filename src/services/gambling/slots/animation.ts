import type { SlotSymbolId } from './constants.js';

/** A reel cell: a stopped symbol, or `null` while that reel is still spinning. */
export type SlotCell = SlotSymbolId | null;

/** OwO stops the reels 1 → 3 → 2, so the middle reel lands last. */
export const STOP_ORDER = [0, 2, 1] as const;

/** Cosmetic frames; the outcome is already fixed by `playSlots`. */
export function stopFrames(result: readonly SlotSymbolId[]): SlotCell[][] {
  const frames: SlotCell[][] = [[null, null, null]];
  for (let step = 1; step < STOP_ORDER.length; step++) {
    const stopped = new Set(STOP_ORDER.slice(0, step));
    frames.push(result.map((id, reel) => (stopped.has(reel as 0 | 1 | 2) ? id : null)));
  }
  return frames;
}

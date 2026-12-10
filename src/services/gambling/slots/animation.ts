import { SLOT_SYMBOLS, type SlotSymbolId } from './constants.js';

/** Symbols advance per frame so the reel reads as motion, not a random reshuffle. */
const STEP = 3;

export interface SpinFrameOptions {
  frames?: number;
  rng?: () => number;
}

function same(a: readonly SlotSymbolId[], b: readonly SlotSymbolId[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

function advance(frame: SlotSymbolId[], steps: number): SlotSymbolId[] {
  return frame.map((id, reel) => {
    const index = SLOT_SYMBOLS.findIndex((symbol) => symbol.id === id);
    return SLOT_SYMBOLS[(index + steps + reel) % SLOT_SYMBOLS.length]!.id;
  });
}

/** Three visible rows per reel, so edits read as vertical motion. */
export function symbolWindow(reels: readonly SlotSymbolId[]): SlotSymbolId[][] {
  const total = SLOT_SYMBOLS.length;
  const rows: SlotSymbolId[][] = [[], [], []];
  for (const id of reels) {
    const index = SLOT_SYMBOLS.findIndex((symbol) => symbol.id === id);
    rows[0]!.push(SLOT_SYMBOLS[(index - 1 + total) % total]!.id);
    rows[1]!.push(id);
    rows[2]!.push(SLOT_SYMBOLS[(index + 1) % total]!.id);
  }
  return rows;
}

/** Cosmetic reel frames; the real outcome is already fixed by playSlots. */
export function spinFrames(
  result: readonly SlotSymbolId[],
  options: SpinFrameOptions = {},
): SlotSymbolId[][] {
  const rng = options.rng ?? Math.random;
  const count = Math.max(1, options.frames ?? 3);
  const total = SLOT_SYMBOLS.length;
  const offsets = result.map(() => Math.floor(rng() * total));
  const frames: SlotSymbolId[][] = [];

  for (let f = 0; f < count; f++) {
    let frame = offsets.map(
      (offset, reel) => SLOT_SYMBOLS[(offset + f * STEP + reel) % total]!.id,
    );
    for (let attempt = 0; attempt < total; attempt++) {
      const previous = frames.at(-1);
      if (!same(frame, result) && !(previous && same(frame, previous))) break;
      frame = advance(frame, 1);
    }
    frames.push(frame);
  }

  return frames;
}

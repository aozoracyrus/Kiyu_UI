import { describe, expect, it } from 'vitest';
import { spinFrames, symbolWindow } from '../../src/services/gambling/slots/animation.js';
import { SLOT_SYMBOLS, type SlotSymbolId } from '../../src/services/gambling/slots/constants.js';

const VALID = new Set(SLOT_SYMBOLS.map((symbol) => symbol.id));

function seeded(values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length]!;
}

describe('slot spin frames', () => {
  it('builds three frames of three valid symbols', () => {
    const frames = spinFrames(['cherry', 'lemon', 'gem'], { rng: seeded([0, 0.3, 0.7]) });
    expect(frames).toHaveLength(3);
    for (const frame of frames) {
      expect(frame).toHaveLength(3);
      for (const id of frame) expect(VALID.has(id)).toBe(true);
    }
  });

  it('never reveals the final result before the last edit', () => {
    const result: SlotSymbolId[] = ['seven', 'seven', 'seven'];
    for (let seed = 0; seed < 64; seed++) {
      const frames = spinFrames(result, {
        rng: seeded([(seed % 8) / 8, ((seed * 3) % 8) / 8, ((seed * 5) % 8) / 8]),
      });
      for (const frame of frames) expect(frame).not.toEqual(result);
    }
  });

  it('keeps consecutive frames distinct so the reel visibly moves', () => {
    const frames = spinFrames(['bell', 'star', 'gem'], { rng: seeded([0.1, 0.2, 0.3]) });
    for (let i = 1; i < frames.length; i++) expect(frames[i]).not.toEqual(frames[i - 1]);
  });

  it('wraps a frame in a three-row window with the frame on the payline', () => {
    const reels: SlotSymbolId[] = ['cherry', 'seven', 'gem'];
    const rows = symbolWindow(reels);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual(reels);
    for (const row of rows) for (const id of row) expect(VALID.has(id)).toBe(true);
  });

  it('honours a custom frame count', () => {
    expect(spinFrames(['cherry', 'cherry', 'cherry'], { frames: 5 })).toHaveLength(5);
  });
});

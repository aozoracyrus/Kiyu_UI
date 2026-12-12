import { describe, expect, it } from 'vitest';
import { STOP_ORDER, stopFrames } from '../../src/services/gambling/slots/animation.js';

describe('slot reel animation', () => {
  it('starts with every reel spinning', () => {
    const frames = stopFrames(['cherry', 'lemon', 'gem']);
    expect(frames[0]).toEqual([null, null, null]);
  });

  it('stops reel 1, then reel 3, and leaves the middle reel last', () => {
    const frames = stopFrames(['cherry', 'lemon', 'gem']);
    expect(STOP_ORDER).toEqual([0, 2, 1]);
    expect(frames[1]).toEqual(['cherry', null, null]);
    expect(frames[2]).toEqual(['cherry', null, 'gem']);
    expect(frames).toHaveLength(3);
  });

  it('keeps the real outcome in the stopped cells', () => {
    const result = ['seven', 'seven', 'seven'] as const;
    const frames = stopFrames(result);
    const stopped = frames.flat().filter((cell) => cell !== null);
    expect(stopped.every((cell) => cell === 'seven')).toBe(true);
  });
});

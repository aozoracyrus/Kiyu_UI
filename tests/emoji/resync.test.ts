import { describe, expect, it } from 'vitest';
import { reuploadReason } from '../../scripts/emoji/resync.js';

const stored = { emojiId: '1', sha256: 'aaa', animated: false };

describe('emoji resync', () => {
  it('keeps an emoji whose art and animation are unchanged', () => {
    expect(reuploadReason(stored, { sha256: 'aaa', animated: false }, false)).toBeNull();
  });

  it('re-uploads when the rendered art changed', () => {
    expect(reuploadReason(stored, { sha256: 'bbb', animated: false }, false)).toBe('art');
  });

  it('re-uploads when the emoji became animated', () => {
    expect(reuploadReason(stored, { sha256: 'aaa', animated: true }, false)).toBe('animation');
  });

  it('honours an explicit force', () => {
    expect(reuploadReason(stored, { sha256: 'aaa', animated: false }, true)).toBe('force');
  });

  it('does nothing special for an emoji that was never synced', () => {
    expect(reuploadReason(undefined, { sha256: 'aaa', animated: false }, false)).toBeNull();
  });
});

describe('slot spin animation', () => {
  it('ships a 128px gif that Discord will accept', async () => {
    const { readFile } = await import('node:fs/promises');
    const gif = await readFile(new URL('../../assets/slots/spin.gif', import.meta.url));
    expect(gif.subarray(0, 3).toString()).toBe('GIF');
    expect(gif.readUInt16LE(6)).toBe(128);
    expect(gif.readUInt16LE(8)).toBe(128);
    expect(gif.length).toBeLessThan(256 * 1024);
  });
});

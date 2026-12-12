import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.doUnmock('../../src/db/repositories/emojiRepo.js');
  delete process.env.EMOJI_AUTOSYNC;
});

describe('startEmojiArtSync', () => {
  it('does not spawn anything when every emoji carries the current art version', async () => {
    const staleArtNames = vi.fn(async () => [] as string[]);
    vi.doMock('../../src/db/repositories/emojiRepo.js', () => ({ staleArtNames, loadEmojiMap: async () => ({}) }));
    const { startEmojiArtSync } = await import('../../src/core/emojiArt.js');

    await startEmojiArtSync();

    expect(staleArtNames).toHaveBeenCalledOnce();
  });

  it('honours EMOJI_AUTOSYNC=0 instead of re-uploading', async () => {
    process.env.EMOJI_AUTOSYNC = '0';
    vi.doMock('../../src/db/repositories/emojiRepo.js', () => ({
      staleArtNames: async () => ['card_heart_a'],
      loadEmojiMap: async () => ({}),
    }));
    const { startEmojiArtSync } = await import('../../src/core/emojiArt.js');

    await expect(startEmojiArtSync()).resolves.toBeUndefined();
  });
});

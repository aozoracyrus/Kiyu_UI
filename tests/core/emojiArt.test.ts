import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.doUnmock('../../src/db/repositories/emojiRepo.js');
  delete process.env.EMOJI_AUTOSYNC;
});

describe('syncEmojiArt', () => {
  it('stays quiet when every emoji already carries the current art version', async () => {
    vi.doMock('../../src/db/repositories/emojiRepo.js', () => ({
      staleArtNames: async () => [],
    }));
    const { syncEmojiArt } = await import('../../src/core/emojiArt.js');
    await expect(syncEmojiArt()).resolves.toBe(false);
  });

  it('honours EMOJI_AUTOSYNC=0 instead of re-uploading', async () => {
    process.env.EMOJI_AUTOSYNC = '0';
    vi.doMock('../../src/db/repositories/emojiRepo.js', () => ({
      staleArtNames: async () => ['card_heart_a'],
    }));
    const { syncEmojiArt } = await import('../../src/core/emojiArt.js');
    await expect(syncEmojiArt()).resolves.toBe(false);
  });
});

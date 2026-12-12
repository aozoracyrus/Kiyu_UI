import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { EMOJI_ASSETS } from '../../scripts/emoji/assets.js';
import { renderEmojiPng, shapeArt } from '../../scripts/emoji/render.js';
import { EmojiNames } from '../../src/ui/theme.js';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const GIF_SIGNATURES = [Buffer.from('GIF87a'), Buffer.from('GIF89a')];

describe('emoji asset manifest', () => {
  it('covers every EmojiName used by the bot', () => {
    const names = new Set(EMOJI_ASSETS.map((a) => a.name));
    for (const name of EmojiNames) expect(names.has(name), name).toBe(true);
  });

  it('ships vendored artwork for file-backed assets', async () => {
    const assets = new URL('../../assets/', import.meta.url);
    const fileBacked = EMOJI_ASSETS.filter((asset) => asset.file);
    expect(fileBacked.length).toBeGreaterThanOrEqual(19);
    for (const asset of fileBacked) {
      const file = await readFile(new URL(asset.file!, assets));
      const valid = asset.file!.endsWith('.gif')
        ? GIF_SIGNATURES.some((signature) => file.subarray(0, 6).equals(signature))
        : file.subarray(0, 8).equals(PNG_SIGNATURE);
      expect(valid, asset.name).toBe(true);
    }
  });

  it('has unique names and a known shape', () => {
    const names = EMOJI_ASSETS.map((a) => a.name);
    expect(new Set(names).size).toBe(names.length);
    for (const asset of EMOJI_ASSETS) {
      const art = shapeArt(asset.shape);
      let covered = false;
      for (let i = -4; i <= 4 && !covered; i++) {
        for (let j = -4; j <= 4 && !covered; j++) {
          if (art.fg(i / 5, j / 5) || art.accent?.(i / 5, j / 5)) covered = true;
        }
      }
      expect(covered, asset.name).toBe(true);
    }
  });
});

describe('png renderer', () => {
  it('emits a valid 64x64 RGBA png with transparent corners', () => {
    const spec = EMOJI_ASSETS[0];
    expect(spec).toBeDefined();
    const png = renderEmojiPng(spec!, 64);
    expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(png.readUInt32BE(16)).toBe(64);
    expect(png.readUInt32BE(20)).toBe(64);
    expect(png[24]).toBe(8);
    expect(png[25]).toBe(6);
  });

  it('renders every asset without throwing', () => {
    for (const asset of EMOJI_ASSETS) {
      const png = renderEmojiPng(asset, 32);
      expect(png.length).toBeGreaterThan(100);
      expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    }
  });
});

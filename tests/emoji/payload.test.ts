import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { emojiUploadPayload } from '../../scripts/emoji/payload.js';

describe('emojiUploadPayload', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  it('uses the JSON content type discord requires', () => {
    expect(emojiUploadPayload('kcoin', png).headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('embeds the png as a base64 data uri', () => {
    const { body } = emojiUploadPayload('kcoin', png);
    const parsed = JSON.parse(body) as { name: string; image: string };

    expect(parsed.name).toBe('kcoin');
    expect(parsed.image.startsWith('data:image/png;base64,')).toBe(true);
    expect(Buffer.from(parsed.image.split(',')[1] ?? '', 'base64')).toEqual(png);
  });
});

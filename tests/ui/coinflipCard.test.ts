import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { coinflipSpinCard } from '../../src/ui/cards.js';

describe('coinflip spin card', () => {
  it('embeds the toss gif through an attachment reference', () => {
    const payload = coinflipSpinCard({
      locale: 'vi',
      pick: 'heads',
      bet: 100,
      displayName: 'Kiyu',
      frame: 0,
      gifUrl: 'attachment://coin-toss.gif',
    });
    const json = JSON.stringify(payload.components[0]?.toJSON());
    expect(json).toContain('attachment://coin-toss.gif');
    expect(json).toContain('"type":12');
  });

  it('ships the toss gif and both coin faces', async () => {
    const gif = await readFile(new URL('../../assets/coin/toss.gif', import.meta.url));
    expect(gif.subarray(0, 6).toString('ascii')).toMatch(/^GIF8[79]a$/);
    expect(gif.length).toBeGreaterThan(10_000);
    for (const face of ['heads', 'tails']) {
      const png = await readFile(new URL(`../../assets/coin/${face}.png`, import.meta.url));
      expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    }
  });
});

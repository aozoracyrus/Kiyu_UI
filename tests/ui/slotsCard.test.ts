import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { symbolWindow } from '../../src/services/gambling/slots/animation.js';
import { slotsSpinCard } from '../../src/ui/cards.js';

describe('slot spin card', () => {
  it('embeds the reel gif through an attachment reference', () => {
    const payload = slotsSpinCard({
      locale: 'vi',
      window: symbolWindow(['cherry', 'seven', 'gem']),
      bet: 10,
      displayName: 'Kiyu',
      frame: 0,
      gifUrl: 'attachment://slots-spin.gif',
    });
    const json = JSON.stringify(payload.components[0]?.toJSON());
    expect(json).toContain('attachment://slots-spin.gif');
    expect(json).toContain('"type":12');
  });

  it('ships a looping spin gif', async () => {
    const gif = await readFile(new URL('../../assets/slots/spin.gif', import.meta.url));
    expect(gif.subarray(0, 6).toString('ascii')).toMatch(/^GIF8[79]a$/);
    expect(gif.length).toBeGreaterThan(10_000);
  });
});

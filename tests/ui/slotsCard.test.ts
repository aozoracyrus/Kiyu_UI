import { describe, expect, it } from 'vitest';
import { slotMachine, slotsCard, slotsSpinCard } from '../../src/ui/cards.js';

const json = (payload: { components: { toJSON(): unknown }[] }): string =>
  JSON.stringify(payload.components[0]?.toJSON());

describe('slot machine frame', () => {
  it('draws three reels inside a text box', () => {
    const frame = slotMachine(['cherry', 'cherry', 'cherry']);
    const lines = frame.split('\n');
    expect(lines[0]).toBe('__ SLOTS __');
    expect(lines[1]?.startsWith('┌')).toBe(true);
    expect(lines[4]?.startsWith('└')).toBe(true);
    expect(lines[2]?.split('│').length).toBe(5);
  });

  it('renders the final card with the machine and no attachment', () => {
    const payload = slotsCard({
      locale: 'vi',
      result: {
        reels: ['cherry', 'cherry', 'cherry'],
        kind: 'triple',
        multiplier: 3,
        payout: 300,
        net: 200,
      },
      bet: 100,
      balance: 500,
      displayName: 'Kiyu',
    });
    const body = json(payload);
    expect(body).toContain('__ SLOTS __');
    expect(body).toContain('Số dư');
    expect(body).not.toContain('attachment://');
  });

  it('spinning card shows the reels and the spinning label', () => {
    const body = json(
      slotsSpinCard({ locale: 'vi', reels: ['bell', 'bell', 'bell'], bet: 100, displayName: 'Kiyu', frame: 1 }),
    );
    expect(body).toContain('__ SLOTS __');
    expect(body).toContain('Đang quay');
  });
});

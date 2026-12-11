import { describe, expect, it } from 'vitest';
import { giveawayCard } from '../../src/ui/cards.js';

const id = '11111111-2222-3333-4444-555555555555';

describe('giveaway card', () => {
  it('renders an entry button wired to the giveaway id', () => {
    const payload = giveawayCard({
      locale: 'vi',
      giveawayId: id,
      prize: 'Nitro 1 tháng',
      hostId: 'host-1',
      winnerCount: 2,
      endsAt: 1_900_000_000_000,
      entries: 12,
    });
    const json = JSON.stringify(payload.components[0]?.toJSON());
    expect(json).toContain(`giveaway:enter:${id}`);
    expect(json).toContain('<t:1900000000:R>');
    expect(json).toContain('Nitro 1 tháng');
    expect(json).toContain('"disabled":false');
    expect(payload.allowedMentions.users).toBeUndefined();
  });

  it('disables entry and pings only the winners once ended', () => {
    const payload = giveawayCard({
      locale: 'en',
      giveawayId: id,
      prize: 'Steam key',
      hostId: 'host-1',
      winnerCount: 1,
      endsAt: 1_900_000_000_000,
      entries: 12,
      winnerIds: ['winner-9'],
      ended: true,
    });
    const json = JSON.stringify(payload.components[0]?.toJSON());
    expect(json).toContain('"disabled":true');
    expect(json).toContain('<@winner-9>');
    expect(payload.allowedMentions).toEqual({ parse: [], users: ['winner-9'] });
  });

  it('says nobody entered when an ended draw had no winners', () => {
    const payload = giveawayCard({
      locale: 'vi',
      giveawayId: id,
      prize: 'Kcoin',
      hostId: 'host-1',
      winnerCount: 1,
      endsAt: 1_900_000_000_000,
      entries: 0,
      winnerIds: [],
      ended: true,
    });
    const json = JSON.stringify(payload.components[0]?.toJSON());
    expect(json).toContain('Không có ai tham gia');
  });
});

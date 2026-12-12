import { describe, expect, it } from 'vitest';
import { blackjackMessage, slotFrame, slotMachine, slotsCard, slotsSpinCard } from '../../src/ui/cards.js';

const reels = ['cherry', 'cherry', 'cherry'] as const;

describe('slot machine frame', () => {
  it('draws three reels inside a text box', () => {
    const lines = slotMachine(reels).split('\n');
    expect(lines[0]).toBe('__ SLOTS __');
    expect(lines[1]?.startsWith('┌')).toBe(true);
    expect(lines[4]?.startsWith('└')).toBe(true);
    expect(lines[2]?.split('│').length).toBe(5);
  });

  it('puts the sentence on the reel line', () => {
    const lines = slotMachine(reels, 'cược 1 và thắng 3').split('\n');
    expect(lines[2]).toContain('cược 1 và thắng 3');
  });

  it('renders a spinning reel as the spin emoji and stopped reels as symbols', () => {
    const lines = slotFrame(['cherry', null, 'gem']).split('\n');
    expect(lines[2]).toContain('🍒');
    expect(lines[2]).toContain('💎');
    expect(lines[2]?.split('│').length).toBe(5);
  });

  it('sends the result as plain content, not a card', () => {
    const payload = slotsCard({
      locale: 'vi',
      result: { reels: ['cherry', 'cherry', 'cherry'], kind: 'triple', multiplier: 3, payout: 300, net: 200 },
      bet: 100,
      balance: 500,
      displayName: 'Kiyu',
    });
    expect(payload.content).toContain('__ SLOTS __');
    expect(payload.content).toContain('thắng');
    expect(payload.content).toContain('Số dư');
    expect(payload).not.toHaveProperty('flags');
  });

  it('spinning card shows the reels and the spinning label', () => {
    const payload = slotsSpinCard({ locale: 'vi', reels: ['bell', 'bell', 'bell'], bet: 100, displayName: 'Kiyu', frame: 1 });
    expect(payload.content).toContain('__ SLOTS __');
    expect(payload.content).toContain('Đang quay');
  });
});

describe('blackjack message', () => {
  const game = {
    id: 'g1',
    guildId: '1',
    channelId: '2',
    userId: '3',
    bet: 1,
    stake: 1,
    deck: [],
    pendingBetId: 'p1',
    timeoutAt: 0,
    status: 'awaiting' as const,
    dealer: [
      { suit: 'spade' as const, rank: '10' as const },
      { suit: 'heart' as const, rank: '7' as const },
    ],
    player: [
      { suit: 'club' as const, rank: '9' as const },
      { suit: 'diamond' as const, rank: '5' as const },
    ],
    doubled: false,
    createdAt: Date.now(),
  };

  it('renders dealer, player and the action buttons as a plain message', () => {
    const payload = blackjackMessage({ locale: 'vi', game, balance: 10, displayName: 'Kiyu' });
    expect(payload.content).toContain('Nhà cái [10+?]');
    expect(payload.content).toContain('Kiyu [14]');
    expect(payload.content).toContain('đang chơi');
    expect(payload.components).toHaveLength(1);
    const buttons = (payload.components[0]?.toJSON().components ?? []) as { label?: string }[];
    expect(buttons.map((button) => button.label)).toEqual(['Rút', 'Dừng']);
    expect(payload).not.toHaveProperty('flags');
  });

  it('shows the settlement without buttons', () => {
    const payload = blackjackMessage({
      locale: 'vi',
      game: { ...game, status: 'settled' },
      settlement: { outcome: 'win', net: 1, payout: 2 },
      balance: 11,
      displayName: 'Kiyu',
    });
    expect(payload.content).toContain('Bạn thắng');
    expect(payload.components).toHaveLength(0);
  });
});

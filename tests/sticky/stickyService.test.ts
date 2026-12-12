import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Row {
  guildId: string;
  channelId: string;
  content: string;
  messageId: string | null;
}

const rows = new Map<string, Row>();
const key = (guildId: string, channelId: string): string => `${guildId}:${channelId}`;

vi.mock('../../src/db/models/index.js', () => ({
  StickyModel: {
    findOne: (filter: { guildId: string; channelId: string }) => ({
      lean: () => ({ exec: async () => rows.get(key(filter.guildId, filter.channelId)) ?? null }),
    }),
    updateOne: (
      filter: { guildId: string; channelId: string },
      update: { $set?: Partial<Row>; $setOnInsert?: Partial<Row> },
    ) => ({
      exec: async () => {
        const id = key(filter.guildId, filter.channelId);
        const current = rows.get(id) ?? {
          guildId: filter.guildId,
          channelId: filter.channelId,
          content: '',
          messageId: null,
          ...update.$setOnInsert,
        };
        rows.set(id, { ...current, ...update.$set });
      },
    }),
    deleteOne: (filter: { guildId: string; channelId: string }) => ({
      exec: async () => ({ deletedCount: rows.delete(key(filter.guildId, filter.channelId)) ? 1 : 0 }),
    }),
  },
}));

const { clearSticky, rememberStickyMessage, repostSticky, setSticky } = await import(
  '../../src/services/sticky/stickyService.js'
);

function fakeMessage() {
  return {
    guildId: 'g1',
    channelId: 'c1',
    channel: {
      isSendable: () => true,
      messages: { delete: vi.fn(async () => undefined) },
      send: vi.fn(async () => ({ id: `sticky-${Math.random().toString(36).slice(2, 7)}` })),
    },
  };
}

describe('sticky repost', () => {
  beforeEach(() => {
    rows.clear();
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await clearSticky('g1', 'c1');
    vi.useRealTimers();
  });

  it('deletes the previous sticky and posts a fresh one at the bottom', async () => {
    await setSticky('g1', 'c1', 'luật server');
    await rememberStickyMessage('g1', 'c1', 'old-id');

    const message = fakeMessage();
    await repostSticky(message as never);

    expect(message.channel.messages.delete).toHaveBeenCalledWith('old-id');
    expect(message.channel.send).toHaveBeenCalledWith({
      content: 'luật server',
      allowedMentions: { parse: [] },
    });
    expect(rows.get('g1:c1')?.messageId).toMatch(/^sticky-/);
  });

  it('defers the repost of a busy channel instead of skipping it', async () => {
    await setSticky('g1', 'c1', 'luật server');

    const first = fakeMessage();
    await repostSticky(first as never);

    const second = fakeMessage();
    await repostSticky(second as never);
    expect(second.channel.send).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4_000);
    expect(second.channel.send).toHaveBeenCalledWith({
      content: 'luật server',
      allowedMentions: { parse: [] },
    });
  });

  it('does nothing once the sticky is removed', async () => {
    await setSticky('g1', 'c1', 'luật server');
    await clearSticky('g1', 'c1');

    const message = fakeMessage();
    await repostSticky(message as never);
    expect(message.channel.send).not.toHaveBeenCalled();
  });
});

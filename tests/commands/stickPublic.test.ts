import { describe, expect, it, vi } from 'vitest';

const sent: { content: string }[] = [];
const stored: string[] = [];

vi.mock('../../src/core/cmdHelpers.js', () => ({
  localeOf: async () => 'vi',
  gid: () => '1',
  displayNameOf: () => 'Tester',
}));
vi.mock('../../src/core/permissions.js', () => ({ can: async () => true }));
vi.mock('../../src/services/sticky/stickyService.js', () => ({
  getSticky: async () => ({ content: stored[0] ?? '' }),
  setSticky: async (_g: string, _c: string, text: string) => {
    stored[0] = text;
  },
  clearSticky: async () => true,
  rememberStickyMessage: async () => undefined,
}));

const { default: stick } = await import('../../src/commands/utility/stick.js');

interface Recorded {
  defer?: { flags?: number };
  edit?: { components?: unknown[] };
}

function fakeInteraction(text: string): { interaction: never; recorded: Recorded } {
  const recorded: Recorded = {};
  const interaction = {
    channelId: '42',
    channel: {
      isSendable: () => true,
      send: async (payload: { content: string }) => {
        sent.push(payload);
        return { id: 'm1' };
      },
    },
    options: {
      getString: () => text,
      getBoolean: () => false,
    },
    deferReply: async (options?: { flags?: number }) => {
      recorded.defer = options;
    },
    editReply: async (payload: { components?: unknown[] }) => {
      recorded.edit = payload;
    },
  };
  return { interaction: interaction as never, recorded };
}

describe('/stick stays public', () => {
  it('defers publicly and posts the sticky text in the channel', async () => {
    const { interaction, recorded } = fakeInteraction('luật server ở đây');
    await stick.execute(interaction);

    expect(recorded.defer?.flags).toBeUndefined();
    expect(sent.at(-1)?.content).toBe('luật server ở đây');
  });

  it('confirms with a public components card', async () => {
    const { interaction, recorded } = fakeInteraction('nội quy');
    await stick.execute(interaction);

    expect(recorded.edit?.components?.length).toBe(1);
  });
});

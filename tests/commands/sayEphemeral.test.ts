import { MessageFlags } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/core/cmdHelpers.js', () => ({
  localeOf: async () => 'vi',
  gid: () => '1',
  displayNameOf: () => 'Tester',
}));
vi.mock('../../src/core/permissions.js', () => ({ can: async () => true }));

const { default: say } = await import('../../src/commands/utility/say.js');

interface Recorded {
  defer?: { flags?: number };
  edit?: { components?: unknown[]; flags?: number; content?: string };
  sent: { content: string; allowedMentions: { parse: string[] } }[];
}

function fakeInteraction(text: string): { interaction: never; recorded: Recorded } {
  const recorded: Recorded = { sent: [] };
  const channel = {
    id: '42',
    isSendable: () => true,
    send: async (payload: { content: string; allowedMentions: { parse: [] } }) => {
      recorded.sent.push(payload);
      return { id: 'm1' };
    },
  };
  const interaction = {
    channel,
    channelId: '42',
    options: {
      getString: () => text,
      getChannel: () => null,
    },
    deferReply: async (options?: { flags?: number }) => {
      recorded.defer = options;
    },
    editReply: async (payload: { components?: unknown[]; flags?: number; content?: string }) => {
      recorded.edit = payload;
    },
  };
  return { interaction: interaction as never, recorded };
}

describe('/say confirmation', () => {
  it('defers ephemerally so the channel only sees the sent message', async () => {
    const { interaction, recorded } = fakeInteraction('xin chào');
    await say.execute(interaction);

    expect(recorded.defer?.flags).toBe(MessageFlags.Ephemeral);
    expect(recorded.sent).toEqual([{ content: 'xin chào', allowedMentions: { parse: [] } }]);
  });

  it('edits the deferred reply into a components card', async () => {
    const { interaction, recorded } = fakeInteraction('hello');
    await say.execute(interaction);

    expect(recorded.edit?.components?.length).toBe(1);
    expect(recorded.edit?.flags).toBe(MessageFlags.IsComponentsV2);
  });
});

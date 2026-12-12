import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ ...(await import('../../src/config/defaults.js')).DEFAULTS, guildId: 'g1', prefix: 'k' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

describe('prefix routing', () => {
  it('runs a slash command handler from a prefixed message', async () => {
    const { DEFAULTS } = await import('../../src/config/defaults.js');
    const { CooldownManager } = await import('../../src/core/cooldowns.js');
    const { DedupeCache } = await import('../../src/core/dedupe.js');
    const handler = (await import('../../src/events/messageCreate.js')).default;
    const ping = (await import('../../src/commands/utility/ping.js')).default;

    const send = vi.fn(async (_payload: unknown) => ({
      edit: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    }));
    const client = {
      commands: new Map([[ping.data.name, ping]]),
      cooldowns: new CooldownManager(),
      dedupe: new DedupeCache(),
      user: { id: 'bot' },
      ws: { ping: 12 },
    };
    const message = {
      id: 'm1',
      content: 'k ping',
      system: false,
      guildId: 'g1',
      guild: { id: 'g1', members: { fetch: async () => null } },
      channel: { id: 'c1', isSendable: () => true, send },
      channelId: 'c1',
      author: { id: 'u1', bot: false },
      member: null,
      createdTimestamp: Date.now(),
      client,
      inGuild: () => true,
    };

    await handler.execute(message as never);

    expect(send).toHaveBeenCalled();
    expect(DEFAULTS.prefix).toBe('k');
  });

  it('answers with the real prefix when the message uses another one', async () => {
    const { CooldownManager } = await import('../../src/core/cooldowns.js');
    const { DedupeCache } = await import('../../src/core/dedupe.js');
    const handler = (await import('../../src/events/messageCreate.js')).default;
    const ping = (await import('../../src/commands/utility/ping.js')).default;

    const send = vi.fn(async (_payload: unknown) => ({
      edit: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    }));
    const client = {
      commands: new Map([[ping.data.name, ping]]),
      cooldowns: new CooldownManager(),
      dedupe: new DedupeCache(),
      user: { id: 'bot' },
      ws: { ping: 12 },
    };
    const message = {
      id: 'm2',
      content: '!ping',
      system: false,
      guildId: 'g1',
      guild: { id: 'g1', members: { fetch: async () => null } },
      channel: { id: 'c1', isSendable: () => true, send },
      channelId: 'c1',
      author: { id: 'u2', bot: false },
      member: null,
      createdTimestamp: Date.now(),
      client,
      inGuild: () => true,
    };

    await handler.execute(message as never);

    expect(send).toHaveBeenCalledOnce();
    const payload = send.mock.calls[0]?.[0] as unknown as { components: { toJSON: () => unknown }[] };
    expect(JSON.stringify(payload.components[0]?.toJSON())).toContain('k ping');
  });
});

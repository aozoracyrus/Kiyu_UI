import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Holder = {
  user: { id: string };
  memberPermissions?: { has: () => boolean } | null;
  guildId?: string | null;
};

async function load() {
  return import('../../src/core/permissions.js');
}

describe('owner id matching', () => {
  it('matches the exact id only', async () => {
    const { isOwnerId } = await load();
    expect(isOwnerId('42', '42')).toBe(true);
    expect(isOwnerId('42', '420')).toBe(false);
    expect(isOwnerId('420', '42')).toBe(false);
  });

  it('treats blank or missing owners as unset', async () => {
    const { isOwnerId } = await load();
    expect(isOwnerId('42', undefined)).toBe(false);
    expect(isOwnerId('42', null)).toBe(false);
    expect(isOwnerId('42', '   ')).toBe(false);
  });
});

describe('isGuildAdmin', () => {
  it('matches ids stored in the guild admin list', async () => {
    const { isGuildAdmin } = await load();
    expect(isGuildAdmin('7', ['1', '7'])).toBe(true);
    expect(isGuildAdmin('7', ['1'])).toBe(false);
  });

  it('handles missing lists', async () => {
    const { isGuildAdmin } = await load();
    expect(isGuildAdmin('7', [])).toBe(false);
    expect(isGuildAdmin('7', undefined)).toBe(false);
    expect(isGuildAdmin('7', null)).toBe(false);
  });
});

describe('can() owner override', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('lets the configured owner through without any permission', async () => {
    vi.stubEnv('BOT_OWNER_ID', '424242');
    const { can } = await load();
    const owner: Holder = { user: { id: '424242' }, memberPermissions: { has: () => false } };
    expect(await can(owner as never, 1n as never)).toBe(true);
  });

  it('lets the owner through even with null memberPermissions', async () => {
    vi.stubEnv('BOT_OWNER_ID', '424242');
    const { can } = await load();
    expect(await can({ user: { id: '424242' }, memberPermissions: null } as never, 1n as never)).toBe(true);
  });

  it('still blocks everyone else', async () => {
    vi.stubEnv('BOT_OWNER_ID', '424242');
    const { can } = await load();
    expect(await can({ user: { id: '1' }, memberPermissions: { has: () => false } } as never, 1n as never)).toBe(false);
    expect(await can({ user: { id: '1' }, memberPermissions: null } as never, 1n as never)).toBe(false);
  });

  it('falls back to Discord permissions when no owner is configured', async () => {
    vi.stubEnv('BOT_OWNER_ID', '');
    const { can } = await load();
    expect(await can({ user: { id: '424242' }, memberPermissions: { has: () => true } } as never, 1n as never)).toBe(true);
    expect(await can({ user: { id: '424242' }, memberPermissions: { has: () => false } } as never, 1n as never)).toBe(false);
  });
});

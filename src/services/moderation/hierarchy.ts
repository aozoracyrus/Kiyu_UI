import type { Guild, GuildMember, PermissionResolvable } from 'discord.js';

export type GuardResult = { ok: true } | { ok: false; reason: string };

export interface GuardInput {
  guild: Guild;
  actor: GuildMember;
  target: GuildMember;
  bot: GuildMember;
  requiredPermission: PermissionResolvable;
}

/** Server-side hierarchy + permission checks, independent of Discord's command defaults. */
export function checkHierarchy(input: GuardInput): GuardResult {
  const { guild, actor, target, bot, requiredPermission } = input;

  if (target.id === guild.ownerId) return { ok: false, reason: 'owner' };
  if (target.id === actor.id) return { ok: false, reason: 'self' };
  if (!actor.permissions.has(requiredPermission)) return { ok: false, reason: 'permission' };
  if (actor.roles.highest.position <= target.roles.highest.position) {
    return { ok: false, reason: 'actorPosition' };
  }
  if (bot.roles.highest.position <= target.roles.highest.position) {
    return { ok: false, reason: 'botPosition' };
  }
  if (!bot.permissions.has(requiredPermission)) return { ok: false, reason: 'botPermission' };
  return { ok: true };
}

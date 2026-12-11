import type { ChatInputCommandInteraction, PermissionResolvable } from 'discord.js';
import { env } from '../config/env.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';

/** Configured `BOT_OWNER_ID`, or null when unset/blank. */
export function botOwnerId(): string | null {
  const id = env.BOT_OWNER_ID?.trim();
  return id ? id : null;
}

export function isOwnerId(userId: string, ownerId?: string | null): boolean {
  const owner = ownerId?.trim();
  return Boolean(owner) && owner === userId;
}

export function isBotOwner(userId: string): boolean {
  return isOwnerId(userId, botOwnerId());
}

/** Per-guild delegate list, managed by `/add-admin`. */
export function isGuildAdmin(
  userId: string,
  admins: readonly string[] | null | undefined,
): boolean {
  return Array.isArray(admins) && admins.includes(userId);
}

type PermissionHolder = Pick<ChatInputCommandInteraction, 'user'> & {
  memberPermissions?: { has(permission: PermissionResolvable): boolean } | null;
  guildId?: string | null;
};

/**
 * Permission gate: bot owner always passes, then Discord permissions, then the guild's
 * admin list (so owner-appointed admins work without a role).
 */
export async function can(
  interaction: PermissionHolder,
  permission: PermissionResolvable,
): Promise<boolean> {
  if (isBotOwner(interaction.user.id)) return true;
  if (interaction.memberPermissions?.has(permission)) return true;
  if (!interaction.guildId) return false;
  const config = await getConfig(interaction.guildId);
  return isGuildAdmin(interaction.user.id, config.admins);
}

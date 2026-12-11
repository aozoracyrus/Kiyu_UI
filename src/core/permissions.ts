import type { ChatInputCommandInteraction, PermissionResolvable } from 'discord.js';
import { env } from '../config/env.js';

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

type PermissionHolder = Pick<ChatInputCommandInteraction, 'user'> & {
  memberPermissions?: { has(permission: PermissionResolvable): boolean } | null;
};

/** Permission gate that always lets the configured bot owner through. */
export function can(interaction: PermissionHolder, permission: PermissionResolvable): boolean {
  if (isBotOwner(interaction.user.id)) return true;
  return interaction.memberPermissions?.has(permission) ?? false;
}

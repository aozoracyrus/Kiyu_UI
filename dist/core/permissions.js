import { env } from '../config/env.js';
/** Configured `BOT_OWNER_ID`, or null when unset/blank. */ export function botOwnerId() {
    const id = env.BOT_OWNER_ID?.trim();
    return id ? id : null;
}
export function isOwnerId(userId, ownerId) {
    const owner = ownerId?.trim();
    return Boolean(owner) && owner === userId;
}
export function isBotOwner(userId) {
    return isOwnerId(userId, botOwnerId());
}
/** Permission gate that always lets the configured bot owner through. */ export function can(interaction, permission) {
    if (isBotOwner(interaction.user.id)) return true;
    return interaction.memberPermissions?.has(permission) ?? false;
}

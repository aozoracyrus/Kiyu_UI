import { getConfig } from '../db/repositories/guildConfigRepo.js';
import { UserError } from '../types/errors.js';
export function gid(interaction) {
    if (!interaction.guildId) throw new UserError('common.error.guildOnly');
    return interaction.guildId;
}
export function guildOf(interaction) {
    if (!interaction.guild) throw new UserError('common.error.guildOnly');
    return interaction.guild;
}
export function actorMember(interaction) {
    const member = interaction.member;
    if (!member || !('roles' in member)) throw new UserError('common.error.guildOnly');
    return member;
}
export function resolveTarget(interaction, option = 'user') {
    const target = interaction.options.getMember(option);
    if (!target) throw new UserError('mod.error.targetMissing');
    const bot = interaction.guild?.members.me;
    if (!bot) throw new UserError('mod.error.botMissing');
    return {
        target,
        bot
    };
}
export async function localeOf(interaction) {
    if (!interaction.guildId) return 'vi';
    return (await getConfig(interaction.guildId)).locale;
}
/** Member display name with a safe fallback for uncached members. */ export function displayNameOf(interaction) {
    const member = interaction.member;
    if (member && 'displayName' in member) return String(member.displayName);
    return interaction.user.displayName;
}

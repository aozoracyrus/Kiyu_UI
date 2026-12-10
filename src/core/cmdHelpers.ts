import type { ChatInputCommandInteraction, Guild, GuildMember } from 'discord.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';
import type { Locale } from '../config/defaults.js';
import { UserError } from '../types/errors.js';

export function gid(interaction: ChatInputCommandInteraction): string {
  if (!interaction.guildId) throw new UserError('common.error.guildOnly');
  return interaction.guildId;
}

export function guildOf(interaction: ChatInputCommandInteraction): Guild {
  if (!interaction.guild) throw new UserError('common.error.guildOnly');
  return interaction.guild;
}

export function actorMember(interaction: ChatInputCommandInteraction): GuildMember {
  const member = interaction.member;
  if (!member || !('roles' in member)) throw new UserError('common.error.guildOnly');
  return member as GuildMember;
}

export function resolveTarget(
  interaction: ChatInputCommandInteraction,
  option = 'user',
): { target: GuildMember; bot: GuildMember } {
  const target = interaction.options.getMember(option) as GuildMember | null;
  if (!target) throw new UserError('mod.error.targetMissing');
  const bot = interaction.guild?.members.me;
  if (!bot) throw new UserError('mod.error.botMissing');
  return { target, bot };
}

export async function localeOf(interaction: ChatInputCommandInteraction): Promise<Locale> {
  if (!interaction.guildId) return 'vi';
  return (await getConfig(interaction.guildId)).locale;
}

/** Member display name with a safe fallback for uncached members. */
export function displayNameOf(interaction: ChatInputCommandInteraction): string {
  const member = interaction.member;
  if (member && 'displayName' in member) return String(member.displayName);
  return interaction.user.displayName;
}

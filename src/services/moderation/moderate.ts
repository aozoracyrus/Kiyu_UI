import type { ChatInputCommandInteraction, GuildMember, PermissionResolvable } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { createCase } from '../../db/repositories/modCaseRepo.js';
import type { ModCaseShape, ModCaseType } from '../../db/models/index.js';
import { t } from '../../core/i18n.js';
import { logger } from '../../core/logger.js';
import { actorMember, guildOf, resolveTarget } from '../../core/cmdHelpers.js';
import { HierarchyError } from '../../types/errors.js';
import { checkHierarchy } from './hierarchy.js';
import { dmUser, postModlog } from './moderationService.js';
import { formatDuration } from './duration.js';
import type { Locale } from '../../config/defaults.js';

export interface ModerateOptions {
  type: Extract<ModCaseType, 'warn' | 'kick' | 'ban' | 'timeout'>;
  permission: PermissionResolvable;
  reason: string;
  durationMs?: number;
  action(target: GuildMember): Promise<void>;
}

export interface ModerateResult {
  modCase: ModCaseShape;
  locale: Locale;
}

/** Shared kick/ban/timeout/warn pipeline: hierarchy → action → case → modlog → DM. */
export async function moderateMember(
  interaction: ChatInputCommandInteraction,
  opts: ModerateOptions,
): Promise<ModerateResult> {
  const guild = guildOf(interaction);
  const { target, bot } = resolveTarget(interaction);
  const actor = actorMember(interaction);
  const config = await getConfig(guild.id);

  const guard = checkHierarchy({
    guild,
    actor,
    target,
    bot,
    requiredPermission: opts.permission,
  });
  if (!guard.ok) throw new HierarchyError(guard.reason);

  await opts.action(target);

  const modCase = await createCase({
    guildId: guild.id,
    type: opts.type,
    targetId: target.id,
    moderatorId: interaction.user.id,
    reason: opts.reason,
    durationMs: opts.durationMs ?? null,
  });

  await postModlog(interaction.client, guild.id, modCase);

  const dmKey =
    opts.type === 'timeout' ? 'mod.dm.timeout' : `mod.dm.${opts.type}`;
  const dmVars: Record<string, string | number> = {
    guild: guild.name,
    reason: opts.reason || t(config.locale, 'mod.reason.none'),
  };
  if (opts.durationMs) dmVars.duration = formatDuration(opts.durationMs);
  await dmUser(interaction.client, target.id, t(config.locale, dmKey, dmVars)).catch((err: unknown) => {
    logger.debug({ err, userId: target.id }, 'mod dm failed');
  });

  return { modCase, locale: config.locale };
}

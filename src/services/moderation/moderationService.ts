import type { Client } from 'discord.js';
import type { ModCaseShape } from '../../db/models/index.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { card, type CardPayload } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { sanitizeUserText } from '../../ui/sanitize.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { logger } from '../../core/logger.js';
import { formatDuration } from './duration.js';
import type { Locale } from '../../config/defaults.js';

export function caseCard(c: ModCaseShape, locale: Locale): CardPayload {
  const lines = [
    `**${t(locale, 'mod.card.target')}:** <@${c.targetId ?? '0'}> (${c.targetId ?? '—'})`,
    `**${t(locale, 'mod.card.moderator')}:** <@${c.moderatorId}>`,
    `**${t(locale, 'mod.card.reason')}:** ${sanitizeUserText(c.reason || '—')}`,
  ];
  if (c.durationMs) {
    lines.push(`**${t(locale, 'mod.card.duration')}:** ${formatDuration(c.durationMs)}`);
  }
  const detail = c.extra && Object.keys(c.extra).length > 0 ? JSON.stringify(c.extra) : null;
  if (detail) lines.push(`**${t(locale, 'mod.card.extra')}:** ${sanitizeUserText(detail, 300)}`);

  return card({
    title: `${emo('hammer')} ${t(locale, 'mod.card.title', { id: c.caseId, type: c.type.toUpperCase() })}`,
    color: Colors.mod,
    lines,
    footer: `${t(locale, 'mod.card.footer')} • <t:${Math.floor(c.createdAt.getTime() / 1000)}:F>`,
  });
}

/** Post a case card to the configured mod-log channel. Never throws into the command flow. */
export async function postModlog(client: Client, guildId: string, c: ModCaseShape): Promise<void> {
  try {
    const config = await getConfig(guildId);
    const channelId = config.logs.modlogChannelId;
    if (!channelId) return;
    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isSendable()) return;
    await channel.send(caseCard(c, config.locale));
  } catch (err) {
    logger.warn({ err, guildId, caseId: c.caseId }, 'failed to post modlog card');
  }
}

/** Best-effort DM notice; closed DMs are ignored. */
export async function dmUser(client: Client, userId: string, message: string): Promise<void> {
  try {
    const user = await client.users.fetch(userId);
    await user.send(message);
  } catch (err) {
    logger.debug({ err, userId }, 'dm notice failed');
  }
}

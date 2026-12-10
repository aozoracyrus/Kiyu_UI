import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getConfig, updateConfig } from '../../db/repositories/guildConfigRepo.js';
import { ENV_CEILINGS } from '../../config/defaults.js';
import { env } from '../../config/env.js';
import * as budget from '../../services/ai/budget.js';
import { reset } from '../../services/ai/conversation.js';
import { breakerOpen } from '../../services/ai/gemini.js';
import { aiStatsCard } from '../../ui/cards.js';
import { card, ephemeralCard, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

function requireManage(interaction: Parameters<Command['execute']>[0]): void {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    throw new UserError('common.error.permission');
  }
}

export default {
  data: new SlashCommandBuilder()
    .setName('ai')
    .setDescription('Gemini AI controls')
    .addSubcommand((s) =>
      s
        .setName('enable')
        .setDescription('Enable or disable AI')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On/off').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('channel')
        .setDescription('Set the AI auto-reply channel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Channel (omit to clear)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('persona')
        .setDescription('Set a server persona')
        .addStringOption((o) => o.setName('text').setDescription('Persona (empty to clear)').setMaxLength(500)),
    )
    .addSubcommand((s) =>
      s
        .setName('budget')
        .setDescription('Set daily request caps')
        .addIntegerOption((o) => o.setName('per_user').setDescription('Per-user daily requests').setMinValue(1))
        .addIntegerOption((o) => o.setName('per_guild').setDescription('Per-guild daily requests').setMinValue(1)),
    )
    .addSubcommand((s) => s.setName('reset').setDescription('Reset your conversation history here'))
    .addSubcommand((s) => s.setName('stats').setDescription('Show AI usage stats')),
  async execute(interaction) {
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const sub = interaction.options.getSubcommand();

    if (sub === 'reset') {
      await reset(guildId, interaction.channelId, interaction.user.id);
      await interaction.reply(
        ephemeralCard({
          title: `${emo('check')} ${t(locale, 'ai.reset.title')}`,
          color: Colors.win,
          lines: [t(locale, 'ai.reset.body')],
        }),
      );
      return;
    }

    if (sub === 'stats') {
      await interaction.deferReply();
      const config = await getConfig(guildId);
      const snap = await budget.snapshot(guildId, interaction.user.id, config.ai);
      await interaction.editReply(
        aiStatsCard({
          locale,
          ...snap,
          model: env.GEMINI_MODEL,
          breakerOpen: breakerOpen(),
        }),
      );
      return;
    }

    requireManage(interaction);
    await interaction.deferReply();

    if (sub === 'enable') {
      const enabled = interaction.options.getBoolean('enabled', true);
      await updateConfig(guildId, { 'ai.enabled': enabled });
      await interaction.editReply(
        card({
          title: `${emo('robot')} ${t(locale, 'ai.config.title')}`,
          color: Colors.ai,
          lines: [kv(t(locale, 'ai.config.enabled'), String(enabled))],
        }),
      );
      return;
    }

    if (sub === 'channel') {
      const channel = interaction.options.getChannel('channel');
      await updateConfig(guildId, { 'ai.channelId': channel?.id ?? null });
      await interaction.editReply(
        card({
          title: `${emo('robot')} ${t(locale, 'ai.config.title')}`,
          color: Colors.ai,
          lines: [kv(t(locale, 'ai.config.channel'), channel ? `<#${channel.id}>` : t(locale, 'common.none'))],
        }),
      );
      return;
    }

    if (sub === 'persona') {
      const text = interaction.options.getString('text')?.trim() ?? '';
      await updateConfig(guildId, { 'ai.persona': text || null });
      await interaction.editReply(
        card({
          title: `${emo('robot')} ${t(locale, 'ai.config.title')}`,
          color: Colors.ai,
          lines: [kv(t(locale, 'ai.config.persona'), text || t(locale, 'common.none'))],
        }),
      );
      return;
    }

    const perUser = interaction.options.getInteger('per_user');
    const perGuild = interaction.options.getInteger('per_guild');
    const update: Record<string, number> = {};
    if (perUser !== null) {
      update['ai.perUserDailyRequests'] = Math.min(perUser, ENV_CEILINGS.perUserDailyRequests);
    }
    if (perGuild !== null) {
      update['ai.perGuildDailyRequests'] = Math.min(perGuild, ENV_CEILINGS.perGuildDailyRequests);
    }
    if (Object.keys(update).length === 0) throw new UserError('common.error.noChange');

    await updateConfig(guildId, update);
    const config = await getConfig(guildId);
    await interaction.editReply(
      card({
        title: `${emo('robot')} ${t(locale, 'ai.config.title')}`,
        color: Colors.ai,
        lines: [
          kv(t(locale, 'ai.config.perUser'), String(config.ai.perUserDailyRequests)),
          kv(t(locale, 'ai.config.perGuild'), String(config.ai.perGuildDailyRequests)),
        ],
      }),
    );
  },
} satisfies Command;

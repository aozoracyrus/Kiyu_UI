import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { playSlots } from '../../services/gambling/gamblingService.js';
import { parseBet } from '../../services/gambling/bets.js';
import { slotsCard } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('slots')
    .setDescription('Spin the slot machine')
    .addStringOption((o) =>
      o.setName('bet').setDescription('Bet amount, "all" or "half"').setRequired(true),
    ),
  cooldownSeconds: 5,
  async execute(interaction) {
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const config = await getConfig(guildId);

    const balance = await getBalance(guildId, interaction.user.id);
    const bet = parseBet(interaction.options.getString('bet', true), balance, config.economy);

    const { result, balance: after } = await playSlots(guildId, interaction.user.id, bet);
    await interaction.editReply(
      slotsCard({ locale, result, bet, balance: after, displayName: displayNameOf(interaction) }),
    );
  },
} satisfies Command;

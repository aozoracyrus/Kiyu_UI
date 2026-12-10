import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { playCoinflip } from '../../services/gambling/gamblingService.js';
import { parseBet } from '../../services/gambling/bets.js';
import { coinflipCard } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Bet on a coin flip')
    .addStringOption((o) =>
      o
        .setName('side')
        .setDescription('heads or tails')
        .setRequired(true)
        .addChoices({ name: 'heads', value: 'heads' }, { name: 'tails', value: 'tails' }),
    )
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
    const side = interaction.options.getString('side', true) === 'heads' ? 'heads' : 'tails';

    const { result, balance: after } = await playCoinflip(
      guildId,
      interaction.user.id,
      bet,
      side,
    );
    await interaction.editReply(
      coinflipCard({ locale, result, balance: after, displayName: displayNameOf(interaction) }),
    );
  },
} satisfies Command;

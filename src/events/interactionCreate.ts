import {
  Events,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Interaction,
  type InteractionReplyOptions,
  type StringSelectMenuInteraction,
} from 'discord.js';
import { t } from '../core/i18n.js';
import { logger } from '../core/logger.js';
import { getConfig } from '../db/repositories/guildConfigRepo.js';
import { UserError } from '../types/errors.js';
import { ephemeralCard } from '../ui/cv2.js';
import { emo } from '../ui/emoji.js';
import { Colors } from '../ui/theme.js';
import { blackjackMessage, payResultCard, simpleCard } from '../ui/cards.js';
import { payStore } from '../services/economy/payConfirm.js';
import { give } from '../services/economy/economyService.js';
import { dropService } from '../services/drops/dropService.js';
import { toggleEntry } from '../services/giveaway/giveawayService.js';
import { actBlackjack, type BjAction } from '../services/gambling/gamblingService.js';
import { recordCommand } from '../core/metrics.js';
import { buildHelpCard } from '../commands/utility/help.js';

type Repliable = ChatInputCommandInteraction | ButtonInteraction | StringSelectMenuInteraction;

function notice(locale: 'vi' | 'en', body: string, color: number = Colors.neutral): InteractionReplyOptions {
  return ephemeralCard({
    title: `${emo('warning')} ${t(locale, 'common.notice.title')}`,
    lines: [body],
    color,
  });
}

async function respond(interaction: Repliable, payload: InteractionReplyOptions): Promise<void> {
  if (interaction.replied) await interaction.followUp(payload);
  else if (interaction.deferred) {
    await interaction.editReply({ ...payload, flags: MessageFlags.IsComponentsV2 });
  } else await interaction.reply(payload);
}

async function safeLocale(guildId: string | null): Promise<'vi' | 'en'> {
  if (!guildId) return 'vi';
  try {
    return (await getConfig(guildId)).locale;
  } catch {
    return 'vi';
  }
}

async function handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const client = interaction.client;
  const command = client.commands.get(interaction.commandName);
  const locale = await safeLocale(interaction.guildId);

  if (!command) {
    await respond(interaction, notice(locale, t(locale, 'common.error.unknownCommand')));
    return;
  }
  if (!interaction.guildId) {
    await respond(interaction, notice(locale, t(locale, 'common.error.guildOnly')));
    return;
  }

  const cooldown = command.cooldownSeconds ?? 3;
  const remaining = client.cooldowns.hit(interaction.user.id, interaction.commandName, cooldown);
  if (remaining > 0) {
    await respond(interaction, notice(locale, t(locale, 'common.error.cooldown', { seconds: remaining })));
    return;
  }

  try {
    await command.execute(interaction);
    recordCommand();
  } catch (err) {
    if (err instanceof UserError) {
      client.cooldowns.clear(interaction.user.id, interaction.commandName);
      await respond(interaction, notice(locale, t(locale, err.localeKey, err.vars)));
      return;
    }
    logger.error(
      { err, command: interaction.commandName, guildId: interaction.guildId, userId: interaction.user.id },
      'command failed',
    );
    await respond(interaction, notice(locale, t(locale, 'common.error.generic'), Colors.error));
  }
}

async function handleDropClaim(interaction: ButtonInteraction, id: string): Promise<void> {
  const locale = await safeLocale(interaction.guildId);
  const outcome = await dropService.claim(id, interaction.user.id);

  if (!outcome.ok) {
    const key =
      outcome.reason === 'late'
        ? 'drop.error.late'
        : outcome.reason === 'expired'
          ? 'drop.error.expired'
          : 'drop.error.missing';
    await respond(interaction, notice(locale, t(locale, key)));
    return;
  }

  await interaction.reply(
    ephemeralCard({
      title: `${emo('tada')} ${t(locale, 'drop.claimed.title')}`,
      color: Colors.win,
      lines: [t(locale, 'drop.claimed.body', { amount: outcome.amount.toLocaleString() })],
    }),
  );
}

async function handleGiveawayEntry(interaction: ButtonInteraction, giveawayId: string): Promise<void> {
  const locale = await safeLocale(interaction.guildId);
  const outcome = await toggleEntry(giveawayId, interaction.user.id);

  if (!outcome.ok) {
    const key = outcome.reason === 'ended' ? 'giveaway.error.ended' : 'giveaway.error.missing';
    await respond(interaction, notice(locale, t(locale, key)));
    return;
  }

  await interaction.reply(
    ephemeralCard({
      title: `${emo(outcome.joined ? 'ticket' : 'warning')} ${t(
        locale,
        outcome.joined ? 'giveaway.enter.joined.title' : 'giveaway.enter.left.title',
      )}`,
      color: outcome.joined ? Colors.win : Colors.neutral,
      lines: [
        t(locale, outcome.joined ? 'giveaway.enter.joined.body' : 'giveaway.enter.left.body', {
          prize: outcome.prize,
          entries: outcome.entries,
        }),
      ],
    }),
  );
}

async function handlePayButton(interaction: ButtonInteraction, action: string, id: string): Promise<void> {
  const locale = await safeLocale(interaction.guildId);
  const pending = payStore.get(id);

  if (!pending) {
    await respond(interaction, notice(locale, t(locale, 'economy.pay.error.expired')));
    return;
  }
  if (pending.userId !== interaction.user.id) {
    await respond(interaction, notice(locale, t(locale, 'economy.pay.error.notYours')));
    return;
  }

  if (action === 'cancel') {
    payStore.take(id);
    await interaction.update(
      simpleCard({
        locale,
        title: `${emo('cross')} ${t(locale, 'economy.pay.cancelled.title')}`,
        body: t(locale, 'economy.pay.cancelled.body'),
        color: Colors.neutral,
      }),
    );
    return;
  }

  const taken = payStore.take(id);
  if (!taken) {
    await respond(interaction, notice(locale, t(locale, 'economy.pay.error.expired')));
    return;
  }

  try {
    const result = await give(
      taken.guildId,
      taken.userId,
      taken.targetId,
      taken.amount,
      (await getConfig(taken.guildId)).economy.giveTaxPercent,
    );
    await interaction.update(
      payResultCard({
        locale,
        amount: taken.amount,
        received: result.received,
        tax: result.tax,
        targetId: taken.targetId,
        balance: result.balance,
      }),
    );
  } catch (err) {
    if (err instanceof UserError) {
      await interaction.update(
        simpleCard({
          locale,
          title: `${emo('cross')} ${t(locale, 'common.error.title')}`,
          body: t(locale, err.localeKey, err.vars),
          color: Colors.error,
        }),
      );
      return;
    }
    logger.error({ err, guildId: taken.guildId }, 'pay confirm failed');
    await interaction.update(
      simpleCard({
        locale,
        title: `${emo('cross')} ${t(locale, 'common.error.title')}`,
        body: t(locale, 'common.error.generic'),
        color: Colors.error,
      }),
    );
  }
}

async function handleBlackjackButton(
  interaction: ButtonInteraction,
  id: string,
  action: BjAction,
): Promise<void> {
  const locale = await safeLocale(interaction.guildId);
  try {
    const outcome = await actBlackjack(id, interaction.user.id, action);
    await interaction.update(
      blackjackMessage({
        locale,
        game: outcome.game,
        settlement: outcome.settlement,
        balance: outcome.balance,
        displayName: interaction.user.displayName,
      }),
    );
  } catch (err) {
    if (err instanceof UserError) {
      await respond(interaction, notice(locale, t(locale, err.localeKey, err.vars)));
      return;
    }
    logger.error({ err, gameId: id }, 'blackjack action failed');
    await respond(interaction, notice(locale, t(locale, 'common.error.generic'), Colors.error));
  }
}

async function handleHelpSelect(interaction: StringSelectMenuInteraction): Promise<void> {
  const locale = await safeLocale(interaction.guildId);
  const userId = interaction.customId.split(':')[1];
  if (userId !== interaction.user.id) {
    await respond(interaction, notice(locale, t(locale, 'common.error.permission')));
    return;
  }
  const module = interaction.values[0] ?? 'economy';
  await interaction.update(buildHelpCard(interaction.client, locale, interaction.user.id, module));
}

async function handleButton(interaction: ButtonInteraction): Promise<void> {
  const parts = interaction.customId.split(':');
  const scope = parts[0];

  if (scope === 'drop' && parts[1] === 'claim' && parts[2]) {
    await handleDropClaim(interaction, parts[2]);
    return;
  }
  if (scope === 'giveaway' && parts[1] === 'enter' && parts[2]) {
    await handleGiveawayEntry(interaction, parts[2]);
    return;
  }
  if (scope === 'pay' && parts[1] && parts[2]) {
    await handlePayButton(interaction, parts[1], parts[2]);
    return;
  }
  if (scope === 'bj' && parts[1] && parts[2]) {
    await handleBlackjackButton(interaction, parts[1], parts[2] as BjAction);
    return;
  }
  await interaction.deferUpdate().catch(() => undefined);
}

export default {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction): Promise<void> {
    try {
      if (interaction.isChatInputCommand()) {
        await handleCommand(interaction);
        return;
      }
      if (interaction.isButton()) {
        await handleButton(interaction);
        return;
      }
      if (interaction.isStringSelectMenu()) {
        await handleHelpSelect(interaction);
      }
    } catch (err) {
      logger.error({ err, type: interaction.type }, 'interaction handler failed');
    }
  },
};

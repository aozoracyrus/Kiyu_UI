import { PendingBetModel, type PendingBetShape } from '../models/index.js';
import { credit } from './economyRepo.js';
import { logger } from '../../core/logger.js';

export async function createPendingBet(
  guildId: string,
  userId: string,
  game: PendingBetShape['game'],
  amount: number,
): Promise<string> {
  const doc = await PendingBetModel.create({ guildId, userId, game, amount });
  return String(doc._id);
}

export async function updatePendingBetAmount(id: string, amount: number): Promise<void> {
  await PendingBetModel.updateOne({ _id: id }, { $set: { amount } }).exec();
}

export async function deletePendingBet(id: string): Promise<void> {
  await PendingBetModel.deleteOne({ _id: id }).exec();
}

/** Refund every leftover escrow (crash recovery). Safe to call on every boot. */
export async function sweepPendingBets(): Promise<number> {
  const leftovers = await PendingBetModel.find({})
    .lean<(PendingBetShape & { _id: unknown })[]>()
    .exec();
  let refunded = 0;
  for (const bet of leftovers) {
    try {
      await credit(bet.guildId, bet.userId, bet.amount, {});
      await PendingBetModel.deleteOne({ _id: bet._id }).exec();
      refunded += 1;
      logger.warn(
        { guildId: bet.guildId, userId: bet.userId, amount: bet.amount, game: bet.game },
        'refunded orphaned pending bet',
      );
    } catch (err) {
      logger.error({ err, guildId: bet.guildId, userId: bet.userId }, 'failed to refund pending bet');
    }
  }
  return refunded;
}

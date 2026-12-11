import { PendingBetModel } from '../models/index.js';
import { credit } from './economyRepo.js';
import { logger } from '../../core/logger.js';
export async function createPendingBet(guildId, userId, game, amount) {
    const doc = await PendingBetModel.create({
        guildId,
        userId,
        game,
        amount
    });
    return String(doc._id);
}
export async function updatePendingBetAmount(id, amount) {
    await PendingBetModel.updateOne({
        _id: id
    }, {
        $set: {
            amount
        }
    }).exec();
}
export async function deletePendingBet(id) {
    await PendingBetModel.deleteOne({
        _id: id
    }).exec();
}
/** Refund every leftover escrow (crash recovery). Safe to call on every boot. */ export async function sweepPendingBets() {
    const leftovers = await PendingBetModel.find({}).lean().exec();
    let refunded = 0;
    for (const bet of leftovers){
        try {
            await credit(bet.guildId, bet.userId, bet.amount, {});
            await PendingBetModel.deleteOne({
                _id: bet._id
            }).exec();
            refunded += 1;
            logger.warn({
                guildId: bet.guildId,
                userId: bet.userId,
                amount: bet.amount,
                game: bet.game
            }, 'refunded orphaned pending bet');
        } catch (err) {
            logger.error({
                err,
                guildId: bet.guildId,
                userId: bet.userId
            }, 'failed to refund pending bet');
        }
    }
    return refunded;
}

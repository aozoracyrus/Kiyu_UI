import { credit, debit, getBalance } from '../../db/repositories/economyRepo.js';
import { createPendingBet, deletePendingBet, updatePendingBetAmount } from '../../db/repositories/pendingBetRepo.js';
import { InfraError, UserError } from '../../types/errors.js';
import { flipCoin } from './coinflip.js';
import { spin } from './slots/engine.js';
import { createDeck, dealerShouldHit, handValue, isBlackjack, settle } from './blackjack/engine.js';
import { blackjackStore } from './blackjack/store.js';
import { cryptoRng } from './rng.js';
async function escrow(guildId, userId, game, amount) {
    await debit(guildId, userId, amount, {
        forBet: true
    });
    try {
        return await createPendingBet(guildId, userId, game, amount);
    } catch (err) {
        await credit(guildId, userId, amount, {}).catch(()=>undefined);
        throw new InfraError('failed to create escrow', err);
    }
}
async function refundEscrow(guildId, userId, amount, pendingId) {
    await credit(guildId, userId, amount, {}).catch(()=>undefined);
    await deletePendingBet(pendingId).catch(()=>undefined);
}
async function payout(guildId, userId, amount, pendingId) {
    if (amount > 0) await credit(guildId, userId, amount, {
        forWin: true
    });
    await deletePendingBet(pendingId);
}
export async function playCoinflip(guildId, userId, bet, side, rng = cryptoRng) {
    const pendingId = await escrow(guildId, userId, 'coinflip', bet);
    let settled = false;
    try {
        const result = flipCoin(side, bet, rng);
        await payout(guildId, userId, result.payout, pendingId);
        settled = true;
        return {
            result,
            balance: await getBalance(guildId, userId)
        };
    } catch (err) {
        if (!settled) await refundEscrow(guildId, userId, bet, pendingId);
        throw err instanceof UserError ? err : new InfraError('coinflip failed', err);
    }
}
export async function playSlots(guildId, userId, bet, rng = cryptoRng) {
    const pendingId = await escrow(guildId, userId, 'slots', bet);
    let settled = false;
    try {
        const result = spin(bet, rng);
        await payout(guildId, userId, result.payout, pendingId);
        settled = true;
        return {
            result,
            balance: await getBalance(guildId, userId)
        };
    } catch (err) {
        if (!settled) await refundEscrow(guildId, userId, bet, pendingId);
        throw err instanceof UserError ? err : new InfraError('slots failed', err);
    }
}
function draw(game) {
    if (game.deck.length === 0) game.deck = createDeck(cryptoRng);
    const card = game.deck.pop();
    if (!card) throw new InfraError('empty deck');
    return card;
}
function dealerPlay(game) {
    while(dealerShouldHit(game.dealer))game.dealer.push(draw(game));
}
async function finalize(game, settlement) {
    game.status = 'settled';
    if (settlement.payout > 0) {
        await credit(game.guildId, game.userId, settlement.payout, {
            forWin: true
        });
    }
    await deletePendingBet(game.pendingBetId);
    blackjackStore.delete(game.id);
}
export async function startBlackjack(input) {
    const { guildId, channelId, userId, bet } = input;
    const pendingBetId = await escrow(guildId, userId, 'blackjack', bet);
    const deck = createDeck(cryptoRng);
    const player = [
        deck.pop(),
        deck.pop()
    ];
    const dealer = [
        deck.pop(),
        deck.pop()
    ];
    const game = blackjackStore.create({
        guildId,
        channelId,
        userId,
        bet,
        stake: bet,
        doubled: false,
        deck,
        player,
        dealer,
        pendingBetId
    });
    let settlement;
    if (isBlackjack(player) || isBlackjack(dealer)) {
        settlement = settle(game.stake, game.player, game.dealer);
        await finalize(game, settlement);
    }
    return {
        game,
        settlement,
        balance: await getBalance(guildId, userId)
    };
}
export async function actBlackjack(gameId, userId, action) {
    const game = blackjackStore.get(gameId);
    if (!game) throw new UserError('blackjack.error.expired');
    if (game.userId !== userId) throw new UserError('blackjack.error.notYours');
    if (game.status !== 'awaiting') throw new UserError('blackjack.error.finished');
    let settlement;
    if (action === 'hit') {
        game.player.push(draw(game));
        if (handValue(game.player).total > 21) {
            settlement = settle(game.stake, game.player, game.dealer);
            await finalize(game, settlement);
        }
    } else if (action === 'stand') {
        dealerPlay(game);
        settlement = settle(game.stake, game.player, game.dealer);
        await finalize(game, settlement);
    } else {
        if (game.doubled || game.player.length !== 2) throw new UserError('blackjack.error.doubleNotAllowed');
        await debit(game.guildId, game.userId, game.bet, {
            forBet: true
        });
        game.doubled = true;
        game.stake = game.bet * 2;
        await updatePendingBetAmount(game.pendingBetId, game.stake);
        game.player.push(draw(game));
        if (handValue(game.player).total <= 21) dealerPlay(game);
        settlement = settle(game.stake, game.player, game.dealer);
        await finalize(game, settlement);
    }
    return {
        game,
        settlement,
        balance: await getBalance(game.guildId, game.userId)
    };
}

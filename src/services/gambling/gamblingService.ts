import { credit, debit, getBalance } from '../../db/repositories/economyRepo.js';
import {
  createPendingBet,
  deletePendingBet,
  updatePendingBetAmount,
} from '../../db/repositories/pendingBetRepo.js';
import { InfraError, UserError } from '../../types/errors.js';
import { flipCoin, type CoinSide, type CoinflipResult } from './coinflip.js';
import { spin, type SlotResult } from './slots/engine.js';
import {
  createDeck,
  dealerShouldHit,
  handValue,
  isBlackjack,
  settle,
  type Card,
  type Settlement,
} from './blackjack/engine.js';
import { blackjackStore, type BjGame } from './blackjack/store.js';
import { cryptoRng, type Rng } from './rng.js';

type Game = 'coinflip' | 'slots' | 'blackjack';

async function escrow(guildId: string, userId: string, game: Game, amount: number): Promise<string> {
  await debit(guildId, userId, amount, { forBet: true });
  try {
    return await createPendingBet(guildId, userId, game, amount);
  } catch (err) {
    await credit(guildId, userId, amount, {}).catch(() => undefined);
    throw new InfraError('failed to create escrow', err);
  }
}

async function refundEscrow(guildId: string, userId: string, amount: number, pendingId: string): Promise<void> {
  await credit(guildId, userId, amount, {}).catch(() => undefined);
  await deletePendingBet(pendingId).catch(() => undefined);
}

async function payout(
  guildId: string,
  userId: string,
  amount: number,
  pendingId: string,
): Promise<void> {
  if (amount > 0) await credit(guildId, userId, amount, { forWin: true });
  await deletePendingBet(pendingId);
}

export async function playCoinflip(
  guildId: string,
  userId: string,
  bet: number,
  side: CoinSide,
  rng: Rng = cryptoRng,
): Promise<{ result: CoinflipResult; balance: number }> {
  const pendingId = await escrow(guildId, userId, 'coinflip', bet);
  let settled = false;
  try {
    const result = flipCoin(side, bet, rng);
    await payout(guildId, userId, result.payout, pendingId);
    settled = true;
    return { result, balance: await getBalance(guildId, userId) };
  } catch (err) {
    if (!settled) await refundEscrow(guildId, userId, bet, pendingId);
    throw err instanceof UserError ? err : new InfraError('coinflip failed', err);
  }
}

export async function playSlots(
  guildId: string,
  userId: string,
  bet: number,
  rng: Rng = cryptoRng,
): Promise<{ result: SlotResult; balance: number }> {
  const pendingId = await escrow(guildId, userId, 'slots', bet);
  let settled = false;
  try {
    const result = spin(bet, rng);
    await payout(guildId, userId, result.payout, pendingId);
    settled = true;
    return { result, balance: await getBalance(guildId, userId) };
  } catch (err) {
    if (!settled) await refundEscrow(guildId, userId, bet, pendingId);
    throw err instanceof UserError ? err : new InfraError('slots failed', err);
  }
}

function draw(game: BjGame): Card {
  if (game.deck.length === 0) game.deck = createDeck(cryptoRng);
  const card = game.deck.pop();
  if (!card) throw new InfraError('empty deck');
  return card;
}

function dealerPlay(game: BjGame): void {
  while (dealerShouldHit(game.dealer)) game.dealer.push(draw(game));
}

async function finalize(game: BjGame, settlement: Settlement): Promise<void> {
  game.status = 'settled';
  if (settlement.payout > 0) {
    await credit(game.guildId, game.userId, settlement.payout, { forWin: true });
  }
  await deletePendingBet(game.pendingBetId);
  blackjackStore.delete(game.id);
}

export interface BlackjackOutcome {
  game: BjGame;
  settlement?: Settlement;
  balance: number;
}

export async function startBlackjack(input: {
  guildId: string;
  channelId: string;
  userId: string;
  bet: number;
}): Promise<BlackjackOutcome> {
  const { guildId, channelId, userId, bet } = input;
  const pendingBetId = await escrow(guildId, userId, 'blackjack', bet);

  const deck = createDeck(cryptoRng);
  const player: Card[] = [deck.pop()!, deck.pop()!];
  const dealer: Card[] = [deck.pop()!, deck.pop()!];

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
    pendingBetId,
  });

  let settlement: Settlement | undefined;
  if (isBlackjack(player) || isBlackjack(dealer)) {
    settlement = settle(game.stake, game.player, game.dealer);
    await finalize(game, settlement);
  }

  return { game, settlement, balance: await getBalance(guildId, userId) };
}

export type BjAction = 'hit' | 'stand' | 'double';

export async function actBlackjack(
  gameId: string,
  userId: string,
  action: BjAction,
): Promise<BlackjackOutcome> {
  const game = blackjackStore.get(gameId);
  if (!game) throw new UserError('blackjack.error.expired');
  if (game.userId !== userId) throw new UserError('blackjack.error.notYours');
  if (game.status !== 'awaiting') throw new UserError('blackjack.error.finished');

  let settlement: Settlement | undefined;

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
    await debit(game.guildId, game.userId, game.bet, { forBet: true });
    game.doubled = true;
    game.stake = game.bet * 2;
    await updatePendingBetAmount(game.pendingBetId, game.stake);
    game.player.push(draw(game));
    if (handValue(game.player).total <= 21) dealerPlay(game);
    settlement = settle(game.stake, game.player, game.dealer);
    await finalize(game, settlement);
  }

  return { game, settlement, balance: await getBalance(game.guildId, game.userId) };
}

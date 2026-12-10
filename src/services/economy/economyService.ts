import { MemberModel, type MemberShape } from '../../db/models/index.js';
import { credit, getBalance, getMember, transfer } from '../../db/repositories/economyRepo.js';
import type { GuildConfigShape } from '../../config/defaults.js';
import { UserError } from '../../types/errors.js';

const CLAIM_WINDOW_MS = 22 * 60 * 60 * 1000;
const STREAK_WINDOW_MS = 48 * 60 * 60 * 1000;

export interface DailyResult {
  amount: number;
  balance: number;
  streak: number;
  nextAt: number;
}

export async function claimDaily(
  guildId: string,
  userId: string,
  economy: GuildConfigShape['economy'],
): Promise<DailyResult> {
  const now = Date.now();
  let member = await getMember(guildId, userId);
  if (!member) {
    await credit(guildId, userId, 0, {});
    member = await getMember(guildId, userId);
  }

  const last = member?.economy.dailyLastClaim ?? null;
  const previousStreak = member?.economy.dailyStreak ?? 0;
  const streak =
    last && now - last.getTime() <= STREAK_WINDOW_MS ? previousStreak + 1 : 1;

  const amount =
    economy.dailyBase + Math.min(streak, economy.dailyStreakCap) * economy.dailyStreakBonus;

  const cutoff = new Date(now - CLAIM_WINDOW_MS);
  const updated = await MemberModel.findOneAndUpdate(
    {
      guildId,
      userId,
      $or: [{ 'economy.dailyLastClaim': null }, { 'economy.dailyLastClaim': { $lte: cutoff } }],
    },
    {
      $set: { 'economy.dailyLastClaim': new Date(now), 'economy.dailyStreak': streak },
      $inc: { 'economy.balance': amount },
    },
    { new: true },
  )
    .lean<MemberShape>()
    .exec();

  if (!updated) {
    const nextAt = last ? last.getTime() + CLAIM_WINDOW_MS : now;
    throw new UserError('economy.daily.cooldown', { time: Math.ceil(nextAt / 1000) });
  }

  return {
    amount,
    balance: updated.economy.balance,
    streak,
    nextAt: now + CLAIM_WINDOW_MS,
  };
}

export interface GiveResult {
  received: number;
  tax: number;
  balance: number;
}

export async function give(
  guildId: string,
  fromUserId: string,
  toUserId: string,
  amount: number,
  taxPercent: number,
): Promise<GiveResult> {
  if (!Number.isInteger(amount) || amount < 10) {
    throw new UserError('economy.give.min', { min: 10 });
  }
  const { received, tax } = await transfer(guildId, fromUserId, toUserId, amount, taxPercent);
  return { received, tax, balance: await getBalance(guildId, fromUserId) };
}

import { isDuplicateKey } from '../../db/errors.js';
import { MemberModel, type MemberShape } from '../../db/models/index.js';
import type { GuildConfigShape } from '../../config/defaults.js';
import { levelFromXp, multiplierFor } from './xp.js';
import { cryptoRng, type Rng } from '../gambling/rng.js';
import { setXpAdjustCase } from '../../db/repositories/modCaseRepo.js';

export interface LevelingInput {
  guildId: string;
  userId: string;
  channelId: string;
  contentLength: number;
  roleIds: string[];
}

export interface LevelUp {
  level: number;
  xp: number;
}

export interface XpGrant {
  gained: number;
  levelUp?: LevelUp;
}

/**
 * Grant XP for one message. Guards run first; the cooldown anchor lives in the DB
 * (leveling.lastXpAt) so restarts cannot reset the spam window.
 */
export async function grantXp(
  input: LevelingInput,
  cfg: GuildConfigShape['leveling'],
  rng: Rng = cryptoRng,
): Promise<XpGrant | null> {
  if (!cfg.enabled) return null;
  if (cfg.ignoredChannelIds.includes(input.channelId)) return null;
  if (input.roleIds.some((id) => cfg.ignoredRoleIds.includes(id))) return null;
  if (input.contentLength < cfg.minMessageChars) return null;

  const now = Date.now();
  const cutoff = new Date(now - cfg.cooldownSeconds * 1000);
  const multiplier = multiplierFor(input.roleIds, cfg.roleMultipliers);
  const gained = Math.floor(rng.int(cfg.xpMin, cfg.xpMax) * multiplier);

  const filter = {
    guildId: input.guildId,
    userId: input.userId,
    $or: [{ 'leveling.lastXpAt': null }, { 'leveling.lastXpAt': { $lte: cutoff } }],
  };
  const update = {
    $inc: { 'leveling.xp': gained, 'leveling.messages': 1 },
    $set: { 'leveling.lastXpAt': new Date(now) },
    $setOnInsert: { guildId: input.guildId, userId: input.userId },
  };
  const run = (upsert: boolean): Promise<MemberShape | null> =>
    MemberModel.findOneAndUpdate(filter, update, { upsert, new: true, setDefaultsOnInsert: upsert })
      .lean<MemberShape>()
      .exec();

  // Two messages from the same member can race the first insert; the loser must not insert.
  const doc = await run(true).catch(async (err: unknown) => {
    if (!isDuplicateKey(err)) throw err;
    return run(false);
  });

  if (!doc) return null;

  const info = levelFromXp(doc.leveling.xp);
  if (info.level > doc.leveling.level) {
    await MemberModel.updateOne(
      { guildId: input.guildId, userId: input.userId },
      { $set: { 'leveling.level': info.level } },
    ).exec();
    return { gained, levelUp: { level: info.level, xp: doc.leveling.xp } };
  }

  return { gained };
}

export interface RankInfo {
  level: number;
  intoLevel: number;
  needed: number;
  xp: number;
  messages: number;
  rank: number;
}

export async function rankInfo(guildId: string, userId: string): Promise<RankInfo> {
  const member = await MemberModel.findOne({ guildId, userId }).lean<MemberShape>().exec();
  const xp = member?.leveling.xp ?? 0;
  const info = levelFromXp(xp);
  const above = await MemberModel.countDocuments({ guildId, 'leveling.xp': { $gt: xp } }).exec();
  return {
    level: info.level,
    intoLevel: info.intoLevel,
    needed: info.needed,
    xp,
    messages: member?.leveling.messages ?? 0,
    rank: above + 1,
  };
}

export interface LevelLeaderboardRow {
  userId: string;
  xp: number;
  level: number;
}

export async function levelsLeaderboard(
  guildId: string,
  page: number,
  pageSize = 10,
): Promise<LevelLeaderboardRow[]> {
  const docs = await MemberModel.find({ guildId, 'leveling.xp': { $gt: 0 } })
    .sort({ 'leveling.xp': -1 })
    .skip(Math.max(0, page - 1) * pageSize)
    .limit(pageSize)
    .lean<MemberShape[]>()
    .exec();
  return docs.map((d) => ({ userId: d.userId, xp: d.leveling.xp, level: d.leveling.level }));
}

export type XpAction = 'add' | 'remove' | 'set' | 'reset';

/** Admin XP adjustment. Writes an xp-adjust case and never announces a level-up. */
export async function adminAdjustXp(
  guildId: string,
  targetId: string,
  moderatorId: string,
  action: XpAction,
  amount: number,
): Promise<number> {
  const member = await MemberModel.findOne({ guildId, userId: targetId })
    .lean<MemberShape>()
    .exec();
  const current = member?.leveling.xp ?? 0;

  let next: number;
  switch (action) {
    case 'add':
      next = current + amount;
      break;
    case 'remove':
      next = Math.max(0, current - amount);
      break;
    case 'set':
      next = Math.max(0, amount);
      break;
    default:
      next = 0;
  }

  const level = levelFromXp(next).level;
  await MemberModel.updateOne(
    { guildId, userId: targetId },
    { $set: { 'leveling.xp': next, 'leveling.level': level }, $setOnInsert: { guildId, userId: targetId } },
    { upsert: true, setDefaultsOnInsert: true },
  ).exec();

  await setXpAdjustCase(guildId, targetId, moderatorId, next - current);
  return next;
}

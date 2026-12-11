import { randomUUID } from 'node:crypto';
import type { Client, TextChannel } from 'discord.js';
import { GiveawayModel, type GiveawayShape } from '../../db/models/Giveaway.js';
import { logger } from '../../core/logger.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import type { Locale } from '../../config/defaults.js';
import { giveawayCard } from '../../ui/cards.js';
import { cryptoRng, type Rng } from '../gambling/rng.js';

export const GIVEAWAY_MIN_MS = 10_000;
export const GIVEAWAY_MAX_MS = 14 * 24 * 60 * 60 * 1000;

/** Uniformly pick distinct winners; never returns more than the entry pool holds. */
export function pickWinners(entries: readonly string[], count: number, rng: Rng = cryptoRng): string[] {
  const pool = [...new Set(entries)];
  if (count <= 0 || pool.length === 0) return [];
  return rng.shuffle(pool).slice(0, Math.min(count, pool.length));
}

/**
 * Reroll draw: prefer users who have not won yet, then top up from the rest so the
 * giveaway still yields `count` winners when the pool is big enough.
 */
export function drawRerollWinners(
  entries: readonly string[],
  previousWinners: readonly string[],
  count: number,
  rng: Rng = cryptoRng,
): string[] {
  const fresh = [...new Set(entries)].filter((id) => !previousWinners.includes(id));
  const total = Math.min(count, new Set(entries).size);
  const first = pickWinners(fresh, total, rng);
  if (first.length >= total) return first;
  const rest = [...new Set(entries)].filter((id) => !first.includes(id));
  return [...first, ...pickWinners(rest, total - first.length, rng)];
}

export function isValidGiveawayDuration(ms: number | null): ms is number {
  return ms !== null && ms >= GIVEAWAY_MIN_MS && ms <= GIVEAWAY_MAX_MS;
}

export interface CreateGiveawayInput {
  guildId: string;
  channelId: string;
  hostId: string;
  prize: string;
  winnerCount: number;
  durationMs: number;
}

export type EntryOutcome =
  | { ok: true; joined: boolean; entries: number; prize: string }
  | { ok: false; reason: 'missing' | 'ended' };

export type RerollOutcome =
  | { ok: true; prize: string; winnerIds: string[] }
  | { ok: false; reason: 'missing' | 'active' | 'empty' };

let boundClient: Client | null = null;
const timers = new Map<string, NodeJS.Timeout>();
const refreshes = new Map<string, NodeJS.Timeout>();

export function bindGiveawayClient(client: Client): void {
  boundClient = client;
}

export async function createGiveaway(input: CreateGiveawayInput): Promise<GiveawayShape> {
  const doc = await GiveawayModel.create({
    giveawayId: randomUUID(),
    guildId: input.guildId,
    channelId: input.channelId,
    hostId: input.hostId,
    prize: input.prize,
    winnerCount: input.winnerCount,
    entries: [],
    winnerIds: [],
    endsAt: new Date(Date.now() + input.durationMs),
    status: 'active',
  });
  const giveaway = doc.toObject() as GiveawayShape;
  schedule(giveaway);
  return giveaway;
}

export async function attachGiveawayMessage(giveawayId: string, messageId: string): Promise<void> {
  await GiveawayModel.updateOne({ giveawayId }, { $set: { messageId } });
}

export async function toggleEntry(giveawayId: string, userId: string): Promise<EntryOutcome> {
  const giveaway = await GiveawayModel.findOne({ giveawayId, status: 'active' }).lean<GiveawayShape>();
  if (!giveaway) {
    const exists = await GiveawayModel.exists({ giveawayId });
    return { ok: false, reason: exists ? 'ended' : 'missing' };
  }

  const joined = !giveaway.entries.includes(userId);
  await GiveawayModel.updateOne(
    { giveawayId, status: 'active' },
    joined ? { $addToSet: { entries: userId } } : { $pull: { entries: userId } },
  );
  const updated = await GiveawayModel.findOne({ giveawayId })
    .select({ entries: 1 })
    .lean<Pick<GiveawayShape, 'entries'>>();
  scheduleRefresh(giveawayId);
  return { ok: true, joined, entries: updated?.entries.length ?? 0, prize: giveaway.prize };
}

export async function endGiveaway(
  giveawayId: string,
  reason: 'timer' | 'manual',
): Promise<GiveawayShape | null> {
  const giveaway = await GiveawayModel.findOneAndUpdate(
    { giveawayId, status: 'active' },
    { $set: { status: 'ended', endedAt: new Date() } },
    { new: true },
  ).lean<GiveawayShape>();
  if (!giveaway) return null;

  clearTimer(giveawayId);
  const winnerIds = pickWinners(giveaway.entries, giveaway.winnerCount);
  await GiveawayModel.updateOne({ giveawayId }, { $set: { winnerIds } });
  await refreshMessage(giveawayId);
  logger.info(
    {
      giveawayId,
      reason,
      entries: giveaway.entries.length,
      winners: winnerIds.length,
      guildId: giveaway.guildId,
    },
    'giveaway ended',
  );
  return { ...giveaway, winnerIds };
}

export async function rerollGiveaway(giveawayId: string): Promise<RerollOutcome> {
  const giveaway = await GiveawayModel.findOne({ giveawayId }).lean<GiveawayShape>();
  if (!giveaway) return { ok: false, reason: 'missing' };
  if (giveaway.status === 'active') return { ok: false, reason: 'active' };

  if (giveaway.entries.length === 0) return { ok: false, reason: 'empty' };

  const winnerIds = drawRerollWinners(giveaway.entries, giveaway.winnerIds, giveaway.winnerCount);
  await GiveawayModel.updateOne({ giveawayId }, { $set: { winnerIds } });
  await refreshMessage(giveawayId);
  return { ok: true, prize: giveaway.prize, winnerIds };
}

export async function listActiveGiveaways(guildId: string, limit = 10): Promise<GiveawayShape[]> {
  return GiveawayModel.find({ guildId, status: 'active' })
    .sort({ endsAt: 1 })
    .limit(limit)
    .lean<GiveawayShape[]>();
}

export async function findGiveawayByRef(guildId: string, ref: string): Promise<GiveawayShape | null> {
  return GiveawayModel.findOne({
    guildId,
    $or: [{ giveawayId: ref }, { messageId: ref }],
  }).lean<GiveawayShape>();
}

/** Restart timers for giveaways that survived a restart, ending overdue ones immediately. */
export async function resumeGiveaways(client: Client): Promise<number> {
  bindGiveawayClient(client);
  const active = await GiveawayModel.find({ status: 'active' }).lean<GiveawayShape[]>();
  for (const giveaway of active) {
    if (giveaway.endsAt.getTime() <= Date.now()) await endGiveaway(giveaway.giveawayId, 'timer');
    else schedule(giveaway);
  }
  return active.length;
}

/** Safety net for timers lost to sleep/clock jumps: end anything already past its deadline. */
export async function sweepOverdueGiveaways(now = Date.now()): Promise<number> {
  const overdue = await GiveawayModel.find({ status: 'active', endsAt: { $lte: new Date(now) } })
    .select({ giveawayId: 1 })
    .lean<Pick<GiveawayShape, 'giveawayId'>[]>();
  for (const giveaway of overdue) await endGiveaway(giveaway.giveawayId, 'timer');
  return overdue.length;
}

export function stopGiveawayTimers(): void {
  for (const giveawayId of timers.keys()) clearTimer(giveawayId);
  for (const giveawayId of refreshes.keys()) clearRefresh(giveawayId);
}

function schedule(giveaway: GiveawayShape): void {
  clearTimer(giveaway.giveawayId);
  const delay = Math.min(Math.max(0, giveaway.endsAt.getTime() - Date.now()), GIVEAWAY_MAX_MS);
  const timer = setTimeout(() => void endGiveaway(giveaway.giveawayId, 'timer'), delay);
  timer.unref();
  timers.set(giveaway.giveawayId, timer);
}

function clearTimer(giveawayId: string): void {
  const timer = timers.get(giveawayId);
  if (timer) clearTimeout(timer);
  timers.delete(giveawayId);
}

function scheduleRefresh(giveawayId: string): void {
  if (refreshes.has(giveawayId)) return;
  const timer = setTimeout(() => {
    refreshes.delete(giveawayId);
    void refreshMessage(giveawayId);
  }, 1200);
  timer.unref();
  refreshes.set(giveawayId, timer);
}

function clearRefresh(giveawayId: string): void {
  const timer = refreshes.get(giveawayId);
  if (timer) clearTimeout(timer);
  refreshes.delete(giveawayId);
}

async function localeOfGuild(guildId: string): Promise<Locale> {
  try {
    return (await getConfig(guildId)).locale;
  } catch {
    return 'vi';
  }
}

/** Re-render the giveaway message from its current database state. */
export async function refreshMessage(giveawayId: string): Promise<void> {
  if (!boundClient) return;
  const giveaway = await GiveawayModel.findOne({ giveawayId }).lean<GiveawayShape>();
  if (!giveaway?.messageId) return;

  try {
    const channel = await boundClient.channels.fetch(giveaway.channelId).catch(() => null);
    if (!channel || !channel.isTextBased() || channel.isDMBased()) return;
    const message = await (channel as TextChannel).messages.fetch(giveaway.messageId).catch(() => null);
    if (!message) return;

    const locale = await localeOfGuild(giveaway.guildId);
    await message.edit(
      giveawayCard({
        locale,
        giveawayId: giveaway.giveawayId,
        prize: giveaway.prize,
        hostId: giveaway.hostId,
        winnerCount: giveaway.winnerCount,
        endsAt: giveaway.endsAt.getTime(),
        entries: giveaway.entries.length,
        winnerIds: giveaway.winnerIds,
        ended: giveaway.status === 'ended',
      }),
    );
  } catch (err) {
    logger.warn({ err, giveawayId }, 'failed to refresh giveaway message');
  }
}

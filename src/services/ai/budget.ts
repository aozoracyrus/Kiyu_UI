import { env } from '../../config/env.js';
import { ENV_CEILINGS, type GuildConfigShape } from '../../config/defaults.js';
import { getUsage, recordUsage, claimAlert80, topUsers } from '../../db/repositories/budgetRepo.js';

export type BudgetReason = 'user' | 'guild' | 'global';
export type BudgetCheck = { ok: true } | { ok: false; reason: BudgetReason };

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

export async function check(
  guildId: string,
  userId: string,
  cfg: GuildConfigShape['ai'],
): Promise<BudgetCheck> {
  const userCap = Math.min(cfg.perUserDailyRequests, ENV_CEILINGS.perUserDailyRequests);
  const guildCap = Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests);

  const [user, guild, global] = await Promise.all([
    getUsage('user', guildId, userId),
    getUsage('guild', guildId, ''),
    getUsage('global', '', ''),
  ]);

  if (user.requests >= userCap) return { ok: false, reason: 'user' };
  if (guild.requests >= guildCap) return { ok: false, reason: 'guild' };

  const globalTokens = global.inputTokens + global.outputTokens;
  if (globalTokens >= env.AI_GLOBAL_DAILY_TOKEN_BUDGET) return { ok: false, reason: 'global' };

  return { ok: true };
}

export async function record(guildId: string, userId: string, usage: AiUsage): Promise<void> {
  await recordUsage(guildId, userId, usage);
}

export interface AlertResult {
  guild: boolean;
  global: boolean;
}

/** Fire one alert per scope per day when usage crosses 80% of the cap. */
export async function maybeAlert(
  guildId: string,
  cfg: GuildConfigShape['ai'],
): Promise<AlertResult> {
  const guildCap = Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests);
  const [guild, global] = await Promise.all([
    getUsage('guild', guildId, ''),
    getUsage('global', '', ''),
  ]);

  const result: AlertResult = { guild: false, global: false };
  if (guild.requests >= guildCap * 0.8) {
    result.guild = await claimAlert80('guild', guildId);
  }
  const globalTokens = global.inputTokens + global.outputTokens;
  if (globalTokens >= env.AI_GLOBAL_DAILY_TOKEN_BUDGET * 0.8) {
    result.global = await claimAlert80('global', '');
  }
  return result;
}

export interface UsageSnapshot {
  userRequests: number;
  guildRequests: number;
  guildCap: number;
  globalTokens: number;
  globalBudget: number;
  top: { userId: string; requests: number }[];
}

export async function snapshot(
  guildId: string,
  userId: string,
  cfg: GuildConfigShape['ai'],
): Promise<UsageSnapshot> {
  const [user, guild, global, top] = await Promise.all([
    getUsage('user', guildId, userId),
    getUsage('guild', guildId, ''),
    getUsage('global', '', ''),
    topUsers(guildId, 5),
  ]);
  return {
    userRequests: user.requests,
    guildRequests: guild.requests,
    guildCap: Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests),
    globalTokens: global.inputTokens + global.outputTokens,
    globalBudget: env.AI_GLOBAL_DAILY_TOKEN_BUDGET,
    top,
  };
}

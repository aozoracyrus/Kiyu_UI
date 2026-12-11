import { env } from '../../config/env.js';
import { ENV_CEILINGS } from '../../config/defaults.js';
import { getUsage, recordUsage, claimAlert80, topUsers } from '../../db/repositories/budgetRepo.js';
export async function check(guildId, userId, cfg) {
    const userCap = Math.min(cfg.perUserDailyRequests, ENV_CEILINGS.perUserDailyRequests);
    const guildCap = Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests);
    const [user, guild, global] = await Promise.all([
        getUsage('user', guildId, userId),
        getUsage('guild', guildId, ''),
        getUsage('global', '', '')
    ]);
    if (user.requests >= userCap) return {
        ok: false,
        reason: 'user'
    };
    if (guild.requests >= guildCap) return {
        ok: false,
        reason: 'guild'
    };
    const globalTokens = global.inputTokens + global.outputTokens;
    if (globalTokens >= env.AI_GLOBAL_DAILY_TOKEN_BUDGET) return {
        ok: false,
        reason: 'global'
    };
    return {
        ok: true
    };
}
export async function record(guildId, userId, usage) {
    await recordUsage(guildId, userId, usage);
}
/** Fire one alert per scope per day when usage crosses 80% of the cap. */ export async function maybeAlert(guildId, cfg) {
    const guildCap = Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests);
    const [guild, global] = await Promise.all([
        getUsage('guild', guildId, ''),
        getUsage('global', '', '')
    ]);
    const result = {
        guild: false,
        global: false
    };
    if (guild.requests >= guildCap * 0.8) {
        result.guild = await claimAlert80('guild', guildId);
    }
    const globalTokens = global.inputTokens + global.outputTokens;
    if (globalTokens >= env.AI_GLOBAL_DAILY_TOKEN_BUDGET * 0.8) {
        result.global = await claimAlert80('global', '');
    }
    return result;
}
export async function snapshot(guildId, userId, cfg) {
    const [user, guild, global, top] = await Promise.all([
        getUsage('user', guildId, userId),
        getUsage('guild', guildId, ''),
        getUsage('global', '', ''),
        topUsers(guildId, 5)
    ]);
    return {
        userRequests: user.requests,
        guildRequests: guild.requests,
        guildCap: Math.min(cfg.perGuildDailyRequests, ENV_CEILINGS.perGuildDailyRequests),
        globalTokens: global.inputTokens + global.outputTokens,
        globalBudget: env.AI_GLOBAL_DAILY_TOKEN_BUDGET,
        top
    };
}

import { AiUsageDailyModel, type UsageScope } from '../models/index.js';

export interface UsageSnapshot {
  requests: number;
  inputTokens: number;
  outputTokens: number;
}

export function dateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function keyFor(scope: UsageScope, guildId: string, userId: string) {
  if (scope === 'global') return { scope, guildId: '_', userId: '_' };
  if (scope === 'guild') return { scope, guildId, userId: '_' };
  return { scope, guildId, userId };
}

export async function getUsage(
  scope: UsageScope,
  guildId: string,
  userId: string,
  day = dateKey(),
): Promise<UsageSnapshot> {
  const key = keyFor(scope, guildId, userId);
  const doc = await AiUsageDailyModel.findOne({ dateKey: day, ...key }).lean().exec();
  return {
    requests: doc?.requests ?? 0,
    inputTokens: doc?.inputTokens ?? 0,
    outputTokens: doc?.outputTokens ?? 0,
  };
}

export async function recordUsage(
  guildId: string,
  userId: string,
  usage: { inputTokens: number; outputTokens: number },
  day = dateKey(),
): Promise<void> {
  const scopes: UsageScope[] = ['user', 'guild', 'global'];
  await Promise.all(
    scopes.map((scope) =>
      AiUsageDailyModel.updateOne(
        { dateKey: day, ...keyFor(scope, guildId, userId) },
        {
          $inc: {
            requests: 1,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
          },
          $setOnInsert: { alert80Sent: false },
        },
        { upsert: true },
      ).exec(),
    ),
  );
}

/** Atomically flips the 80% alert flag. Returns true only for the caller that flipped it. */
export async function claimAlert80(
  scope: 'guild' | 'global',
  guildId: string,
  day = dateKey(),
): Promise<boolean> {
  const key = keyFor(scope, guildId, '');
  const res = await AiUsageDailyModel.updateOne(
    { dateKey: day, ...key, alert80Sent: { $ne: true } },
    { $set: { alert80Sent: true } },
  ).exec();
  return (res.modifiedCount ?? 0) > 0;
}

export async function topUsers(
  guildId: string,
  limit = 5,
  day = dateKey(),
): Promise<{ userId: string; requests: number }[]> {
  const docs = await AiUsageDailyModel.find({ dateKey: day, scope: 'user', guildId })
    .sort({ requests: -1 })
    .limit(limit)
    .lean()
    .exec();
  return docs.map((d) => ({ userId: d.userId, requests: d.requests }));
}

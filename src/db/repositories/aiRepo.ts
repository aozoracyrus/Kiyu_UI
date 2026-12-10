import { AiConversationModel, type AiConversationShape, type ConversationTurn } from '../models/index.js';
import { truncate } from '../../ui/sanitize.js';
import type { GuildConfigShape } from '../../config/defaults.js';

const MAX_TURN_CHARS = 2000;

export async function loadTurns(
  guildId: string,
  channelId: string,
  userId: string,
): Promise<ConversationTurn[]> {
  const doc = await AiConversationModel.findOne({ guildId, channelId, userId })
    .lean<AiConversationShape>()
    .exec();
  if (!doc) return [];
  if (doc.expiresAt.getTime() <= Date.now()) return [];
  return doc.turns;
}

export async function appendTurns(
  guildId: string,
  channelId: string,
  userId: string,
  userText: string,
  modelText: string,
  cfg: GuildConfigShape['ai'],
): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + cfg.conversationTtlMinutes * 60_000);
  const newTurns: ConversationTurn[] = [
    { role: 'user', text: truncate(userText, MAX_TURN_CHARS), at: now },
    { role: 'model', text: truncate(modelText, MAX_TURN_CHARS), at: now },
  ];

  const existing = await loadTurns(guildId, channelId, userId);
  const combined = [...existing, ...newTurns].slice(-cfg.historyTurns);

  await AiConversationModel.updateOne(
    { guildId, channelId, userId },
    { $set: { turns: combined, expiresAt }, $setOnInsert: { guildId, channelId, userId } },
    { upsert: true },
  ).exec();
}

export async function resetConversation(
  guildId: string,
  channelId: string,
  userId: string,
): Promise<void> {
  await AiConversationModel.deleteOne({ guildId, channelId, userId }).exec();
}

import { appendTurns, loadTurns, resetConversation } from '../../db/repositories/aiRepo.js';
import type { GuildConfigShape } from '../../config/defaults.js';

export interface GeminiContent {
  role: 'user' | 'model';
  parts: { text: string }[];
}

/** Load conversation history for a (guild, channel, user) scope as Gemini contents. */
export async function loadHistory(
  guildId: string,
  channelId: string,
  userId: string,
  cfg: GuildConfigShape['ai'],
): Promise<GeminiContent[]> {
  const turns = await loadTurns(guildId, channelId, userId);
  return turns.slice(-cfg.historyTurns).map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));
}

export async function appendExchange(
  guildId: string,
  channelId: string,
  userId: string,
  userText: string,
  modelText: string,
  cfg: GuildConfigShape['ai'],
): Promise<void> {
  await appendTurns(guildId, channelId, userId, userText, modelText, cfg);
}

export async function reset(
  guildId: string,
  channelId: string,
  userId: string,
): Promise<void> {
  await resetConversation(guildId, channelId, userId);
}

import { appendTurns, loadTurns, resetConversation } from '../../db/repositories/aiRepo.js';
/** Load conversation history for a (guild, channel, user) scope as Gemini contents. */ export async function loadHistory(guildId, channelId, userId, cfg) {
    const turns = await loadTurns(guildId, channelId, userId);
    return turns.slice(-cfg.historyTurns).map((turn)=>({
            role: turn.role,
            parts: [
                {
                    text: turn.text
                }
            ]
        }));
}
export async function appendExchange(guildId, channelId, userId, userText, modelText, cfg) {
    await appendTurns(guildId, channelId, userId, userText, modelText, cfg);
}
export async function reset(guildId, channelId, userId) {
    await resetConversation(guildId, channelId, userId);
}

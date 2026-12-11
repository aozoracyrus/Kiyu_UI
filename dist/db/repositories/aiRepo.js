import { AiConversationModel } from '../models/index.js';
import { truncate } from '../../ui/sanitize.js';
const MAX_TURN_CHARS = 2000;
export async function loadTurns(guildId, channelId, userId) {
    const doc = await AiConversationModel.findOne({
        guildId,
        channelId,
        userId
    }).lean().exec();
    if (!doc) return [];
    if (doc.expiresAt.getTime() <= Date.now()) return [];
    return doc.turns;
}
export async function appendTurns(guildId, channelId, userId, userText, modelText, cfg) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + cfg.conversationTtlMinutes * 60_000);
    const newTurns = [
        {
            role: 'user',
            text: truncate(userText, MAX_TURN_CHARS),
            at: now
        },
        {
            role: 'model',
            text: truncate(modelText, MAX_TURN_CHARS),
            at: now
        }
    ];
    const existing = await loadTurns(guildId, channelId, userId);
    const combined = [
        ...existing,
        ...newTurns
    ].slice(-cfg.historyTurns);
    await AiConversationModel.updateOne({
        guildId,
        channelId,
        userId
    }, {
        $set: {
            turns: combined,
            expiresAt
        },
        $setOnInsert: {
            guildId,
            channelId,
            userId
        }
    }, {
        upsert: true
    }).exec();
}
export async function resetConversation(guildId, channelId, userId) {
    await AiConversationModel.deleteOne({
        guildId,
        channelId,
        userId
    }).exec();
}

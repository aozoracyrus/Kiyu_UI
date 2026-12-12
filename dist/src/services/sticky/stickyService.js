import { StickyModel } from '../../db/models/index.js';
import { logger } from '../../core/logger.js';
/** Reposts are throttled per channel so a busy chat does not spam the API. */ const REPOST_INTERVAL_MS = 4_000;
const lastRepost = new Map();
export async function getSticky(guildId, channelId) {
    return StickyModel.findOne({
        guildId,
        channelId
    }).lean().exec();
}
export async function setSticky(guildId, channelId, content) {
    await StickyModel.updateOne({
        guildId,
        channelId
    }, {
        $set: {
            content,
            messageId: null
        },
        $setOnInsert: {
            guildId,
            channelId
        }
    }, {
        upsert: true
    }).exec();
    lastRepost.delete(channelId);
}
export async function clearSticky(guildId, channelId) {
    const result = await StickyModel.deleteOne({
        guildId,
        channelId
    }).exec();
    lastRepost.delete(channelId);
    return result.deletedCount > 0;
}
export async function rememberStickyMessage(guildId, channelId, messageId) {
    await StickyModel.updateOne({
        guildId,
        channelId
    }, {
        $set: {
            messageId
        }
    }).exec();
}
/** Moves the sticky message back to the bottom of the channel. */ export async function repostSticky(message) {
    const sticky = await getSticky(message.guildId, message.channelId);
    if (!sticky) return;
    const now = Date.now();
    const last = lastRepost.get(message.channelId) ?? 0;
    if (now - last < REPOST_INTERVAL_MS) return;
    lastRepost.set(message.channelId, now);
    if (!message.channel.isSendable()) return;
    if (sticky.messageId) {
        await message.channel.messages.delete(sticky.messageId).catch((err)=>{
            logger.debug({
                err,
                channelId: message.channelId
            }, 'sticky delete failed');
        });
    }
    const sent = await message.channel.send({
        content: sticky.content,
        allowedMentions: {
            parse: []
        }
    });
    await StickyModel.updateOne({
        guildId: message.guildId,
        channelId: message.channelId
    }, {
        $set: {
            messageId: sent.id
        }
    }).exec();
}

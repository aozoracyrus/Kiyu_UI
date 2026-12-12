import { StickyModel } from '../../db/models/index.js';
import { logger } from '../../core/logger.js';
/** Reposts are throttled per channel so a busy chat does not spam the API. */ const REPOST_INTERVAL_MS = 4_000;
const lastRepost = new Map();
const pendingRepost = new Map();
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
    forgetChannel(channelId);
}
export async function clearSticky(guildId, channelId) {
    const result = await StickyModel.deleteOne({
        guildId,
        channelId
    }).exec();
    forgetChannel(channelId);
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
function forgetChannel(channelId) {
    lastRepost.delete(channelId);
    const timer = pendingRepost.get(channelId);
    if (timer) clearTimeout(timer);
    pendingRepost.delete(channelId);
}
async function moveSticky(channel, guildId, channelId) {
    const sticky = await getSticky(guildId, channelId);
    if (!sticky || !channel.isSendable()) return;
    lastRepost.set(channelId, Date.now());
    if (sticky.messageId) {
        await channel.messages.delete(sticky.messageId).catch((err)=>{
            logger.debug({
                err,
                channelId
            }, 'sticky delete failed');
        });
    }
    const sent = await channel.send({
        content: sticky.content,
        allowedMentions: {
            parse: []
        }
    });
    await StickyModel.updateOne({
        guildId,
        channelId
    }, {
        $set: {
            messageId: sent.id
        }
    }).exec();
}
/**
 * Moves the sticky message back to the bottom of the channel. When the channel is busy the
 * repost is deferred to the end of the throttle window, so the sticky still lands last
 * instead of being skipped for the whole burst.
 */ export async function repostSticky(message) {
    const channelId = message.channelId;
    const wait = REPOST_INTERVAL_MS - (Date.now() - (lastRepost.get(channelId) ?? 0));
    if (wait > 0) {
        if (pendingRepost.has(channelId)) return;
        const timer = setTimeout(()=>{
            pendingRepost.delete(channelId);
            void moveSticky(message.channel, message.guildId, channelId).catch((err)=>{
                logger.debug({
                    err,
                    channelId
                }, 'sticky repost failed');
            });
        }, wait);
        timer.unref?.();
        pendingRepost.set(channelId, timer);
        return;
    }
    lastRepost.set(channelId, Date.now());
    await moveSticky(message.channel, message.guildId, channelId);
}

import { resolveModel } from '../../config/aiModels.js';
import { env } from '../../config/env.js';
import { LIMITS } from '../../config/defaults.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { t } from '../../core/i18n.js';
import { logger } from '../../core/logger.js';
import { recordAiReply } from '../../core/metrics.js';
import { KeyedQueue } from '../../core/queue.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { capChunks, splitTextForCV2 } from '../../ui/split.js';
import { stripBotMentions, stripMassMentions } from '../../ui/sanitize.js';
import { Colors } from '../../ui/theme.js';
import { UserError } from '../../types/errors.js';
import * as budget from './budget.js';
import * as conversation from './conversation.js';
import { generate } from './gemini.js';
import { buildSystemPrompt } from './prompt.js';
const inflight = new Set();
const queue = new KeyedQueue();
function aiCard(chunk, locale, model) {
    return card({
        title: `${emo('robot')} Kiyu UI AI`,
        color: Colors.ai,
        lines: [
            chunk
        ],
        footer: t(locale, 'ai.card.footer', {
            model
        })
    });
}
async function replyNotice(message, locale, key, vars, deleteAfterMs) {
    try {
        const payload = card({
            title: `${emo('warning')} ${t(locale, 'common.notice.title')}`,
            color: Colors.error,
            lines: [
                t(locale, key, vars)
            ]
        });
        const sent = await message.reply(payload);
        setTimeout(()=>{
            void sent.delete().catch(()=>undefined);
        }, deleteAfterMs).unref?.();
    } catch (err) {
        logger.debug({
            err
        }, 'failed to send ai notice');
    }
}
async function isReplyToBot(message, botId) {
    if (!message.reference?.messageId) return false;
    try {
        const referenced = await message.fetchReference();
        return referenced.author?.id === botId;
    } catch  {
        return false;
    }
}
/**
 * AI router. Every guard runs before any API call; messages from bots never reach here
 * (messageCreate filters them) and are also re-checked defensively.
 */ export async function routeMessage(message, botId, cooldowns) {
    if (!message.inGuild()) return;
    if (message.author.bot) return;
    if (!env.AI_ENABLED) return;
    const config = await getConfig(message.guildId);
    const cfg = config.ai;
    const locale = config.locale;
    const model = resolveModel(cfg.model, env.GEMINI_MODEL);
    if (!cfg.enabled) return;
    const isAiChannel = cfg.channelId !== null && cfg.channelId === message.channelId;
    const directMention = message.mentions.users.has(botId);
    const replyToSelf = await isReplyToBot(message, botId);
    if (!isAiChannel && !directMention && !replyToSelf) return;
    const trimmed = message.content.trimStart();
    if (isAiChannel && (trimmed.startsWith('/') || trimmed.startsWith('k!'))) return;
    if (!message.content.trim() && message.attachments.size > 0) return;
    const text = stripBotMentions(message.content, botId);
    if (!text) {
        await replyNotice(message, locale, 'ai.greeting.hint', undefined, 8000);
        return;
    }
    if (text.length > cfg.maxInputChars) {
        await replyNotice(message, locale, 'ai.error.tooLong', {
            max: cfg.maxInputChars
        }, 10_000);
        return;
    }
    const remaining = cooldowns.hit(message.author.id, 'ai', cfg.cooldownSeconds);
    if (remaining > 0) {
        await replyNotice(message, locale, 'ai.error.cooldown', {
            seconds: remaining
        }, 6000);
        return;
    }
    if (inflight.has(message.author.id)) return;
    const budgetCheck = await budget.check(message.guildId, message.author.id, cfg);
    if (!budgetCheck.ok) {
        await replyNotice(message, locale, `ai.error.quota.${budgetCheck.reason}`, undefined, 12_000);
        return;
    }
    inflight.add(message.author.id);
    const typing = setInterval(()=>{
        if (message.channel.isSendable()) void message.channel.sendTyping().catch(()=>undefined);
    }, 8000);
    typing.unref?.();
    if (message.channel.isSendable()) void message.channel.sendTyping().catch(()=>undefined);
    try {
        await queue.run(message.channelId, async ()=>{
            const history = await conversation.loadHistory(message.guildId, message.channelId, message.author.id, cfg);
            const system = buildSystemPrompt(message.guild?.name ?? 'Discord', cfg.persona);
            const result = await generate({
                model,
                system,
                history,
                userText: text,
                maxOutputTokens: cfg.maxOutputTokens
            });
            await budget.record(message.guildId, message.author.id, result.usage);
            const alerts = await budget.maybeAlert(message.guildId, cfg);
            if (alerts.guild || alerts.global) {
                logger.warn({
                    guildId: message.guildId,
                    ...alerts
                }, 'ai usage crossed 80%');
            }
            if (!result.text) {
                await replyNotice(message, locale, 'ai.error.blocked', undefined, 10_000);
                return;
            }
            await conversation.appendExchange(message.guildId, message.channelId, message.author.id, text, result.text, cfg);
            const note = t(locale, 'ai.reply.truncated');
            const chunks = capChunks(splitTextForCV2(result.text), LIMITS.maxAiMessagesPerReply, note);
            const safeChunks = chunks.map((c)=>stripMassMentions(c));
            const first = safeChunks[0];
            if (!first) return;
            await message.reply({
                ...aiCard(first, locale, model),
                allowedMentions: {
                    parse: [],
                    repliedUser: true
                }
            });
            recordAiReply();
            for (const chunk of safeChunks.slice(1)){
                if (message.channel.isSendable()) await message.channel.send(aiCard(chunk, locale, model));
            }
        });
    } catch (err) {
        if (err instanceof UserError) {
            await replyNotice(message, locale, err.localeKey, err.vars, 10_000);
        } else {
            logger.error({
                err,
                guildId: message.guildId
            }, 'ai pipeline failed');
            await replyNotice(message, locale, 'ai.error.generic', undefined, 10_000);
        }
    } finally{
        clearInterval(typing);
        inflight.delete(message.author.id);
    }
}
export function aiInflightCount() {
    return inflight.size;
}

import { UNICODE_FALLBACK } from './theme.js';
import { logger } from '../core/logger.js';
const cache = new Map();
/** Replace the in-memory application-emoji cache (called at boot). */ export function setEmojiCache(entries) {
    cache.clear();
    for (const [name, entry] of Object.entries(entries))cache.set(name, entry);
}
export function clearEmojiCache() {
    cache.clear();
}
export function hasEmoji(name) {
    return cache.has(name);
}
/**
 * Resolve an emoji to a Discord mention when an application emoji is registered,
 * otherwise to its unicode fallback. Never throws — a card must always render.
 */ export function emo(name) {
    const entry = cache.get(name);
    if (entry?.id) {
        return entry.animated ? `<a:${name}:${entry.id}>` : `<:${name}:${entry.id}>`;
    }
    const fallback = UNICODE_FALLBACK[name];
    if (fallback === undefined) {
        logger.debug({
            name
        }, 'unknown emoji requested');
        return '';
    }
    return fallback;
}
/** Format an amount of kcoin with the currency icon and locale-aware separators. */ export function money(amount, locale = 'vi') {
    const tag = locale === 'vi' ? 'vi-VN' : 'en-US';
    return `${emo('kcoin')} **${Math.trunc(amount).toLocaleString(tag)}** kcoin`;
}
/** Button emoji payload: custom when available, else a unicode string. */ export function buttonEmoji(name) {
    const entry = cache.get(name);
    if (entry?.id) return {
        id: entry.id,
        name
    };
    return UNICODE_FALLBACK[name] ?? '•';
}

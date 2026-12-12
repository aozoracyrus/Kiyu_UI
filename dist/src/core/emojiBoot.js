import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEmojiMap } from '../db/repositories/emojiRepo.js';
import { setEmojiCache } from '../ui/emoji.js';
import { EmojiNames } from '../ui/theme.js';
import { logger } from './logger.js';
/**
 * Warm the emoji cache from Mongo, falling back to the generated manifest produced by
 * `npm run emoji:sync`. Cards always render: `emo()` degrades to unicode when empty.
 */ export async function warmEmojiCache() {
    try {
        const fromDb = await loadEmojiMap();
        if (Object.keys(fromDb).length > 0) {
            setEmojiCache(fromDb);
            const count = Object.keys(fromDb).length;
            const missing = EmojiNames.filter((name)=>!(name in fromDb));
            if (missing.length > 0) {
                logger.warn({
                    count,
                    missing: missing.slice(0, 10),
                    missingCount: missing.length
                }, 'emoji cache loaded from db but some emojis are not synced');
            } else {
                logger.info({
                    count
                }, 'emoji cache loaded from db');
            }
            return count;
        }
    } catch (err) {
        logger.warn({
            err
        }, 'emoji db load failed');
    }
    const candidates = [
        resolve(process.cwd(), 'assets', 'emojis', 'generated.json'),
        fileURLToPath(new URL('../../assets/emojis/generated.json', import.meta.url))
    ];
    for (const path of candidates){
        try {
            const parsed = JSON.parse(readFileSync(path, 'utf8'));
            if (parsed.emojis && Object.keys(parsed.emojis).length > 0) {
                setEmojiCache(parsed.emojis);
                logger.info({
                    count: Object.keys(parsed.emojis).length
                }, 'emoji cache loaded from manifest');
                return Object.keys(parsed.emojis).length;
            }
        } catch  {
        // try the next candidate
        }
    }
    logger.info('no emoji manifest found; using unicode fallbacks');
    return 0;
}

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { staleArtNames } from '../db/repositories/emojiRepo.js';
import { EMOJI_ART_VERSION } from '../ui/theme.js';
import { logger } from './logger.js';
const run = promisify(execFile);
const SYNC_TIMEOUT_MS = 5 * 60_000;
/**
 * Re-uploads emoji artwork when `EMOJI_ART_VERSION` moved past what Discord holds.
 * Without this a deploy that only changes the art leaves the old, unreadable
 * emoji on Discord until someone remembers to run the sync script by hand.
 */ export async function syncEmojiArt() {
    const stale = await staleArtNames(EMOJI_ART_VERSION).catch((err)=>{
        logger.warn({
            err
        }, 'emoji art check failed');
        return [];
    });
    if (stale.length === 0) return false;
    logger.warn({
        count: stale.length,
        sample: stale.slice(0, 5),
        artVersion: EMOJI_ART_VERSION
    }, 'emoji art is outdated');
    if (process.env.EMOJI_AUTOSYNC === '0') {
        logger.warn('EMOJI_AUTOSYNC=0: run `npm run emojis:sync` to refresh the artwork');
        return false;
    }
    const script = resolve(process.cwd(), 'dist', 'bundle', 'sync-emojis.mjs');
    if (!existsSync(script)) {
        logger.warn({
            script
        }, 'emoji sync bundle missing, run `npm run emojis:sync`');
        return false;
    }
    try {
        const { stdout } = await run(process.execPath, [
            script
        ], {
            timeout: SYNC_TIMEOUT_MS,
            env: process.env
        });
        const tail = stdout.trim().split('\n').slice(-3).join(' | ');
        logger.info({
            output: tail
        }, 'emoji art re-uploaded');
        return true;
    } catch (err) {
        logger.error({
            err
        }, 'emoji art re-upload failed, run `npm run emojis:sync` manually');
        return false;
    }
}

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEmojiMap, staleArtNames } from '../db/repositories/emojiRepo.js';
import { setEmojiCache } from '../ui/emoji.js';
import { EMOJI_ART_VERSION } from '../ui/theme.js';
import { logger } from './logger.js';
const SYNC_TIMEOUT_MS = 5 * 60_000;
function lockPath() {
    return resolve(process.cwd(), '.emoji-sync.pid');
}
/** True while another sync (from a previous boot or a panel restart) still runs. */ function runningSyncPid() {
    try {
        const pid = Number(readFileSync(lockPath(), 'utf8').trim());
        if (!Number.isInteger(pid) || pid <= 0) return null;
        process.kill(pid, 0);
        return pid;
    } catch  {
        return null;
    }
}
/**
 * Re-uploads emoji artwork when `EMOJI_ART_VERSION` moved past what Discord holds.
 * Runs in the background so a slow upload never delays the bot going online, and is
 * resumable: every finished emoji records the new version, so an interrupted run
 * picks up where it stopped on the next boot.
 */ export async function startEmojiArtSync() {
    const stale = await staleArtNames(EMOJI_ART_VERSION).catch((err)=>{
        logger.warn({
            err
        }, 'emoji art check failed');
        return [];
    });
    if (stale.length === 0) return;
    logger.warn({
        count: stale.length,
        sample: stale.slice(0, 5),
        artVersion: EMOJI_ART_VERSION
    }, 'emoji art is outdated');
    if (process.env.EMOJI_AUTOSYNC === '0') {
        logger.warn('EMOJI_AUTOSYNC=0: run `npm run emojis:sync` to refresh the artwork');
        return;
    }
    const script = resolve(process.cwd(), 'dist', 'bundle', 'sync-emojis.mjs');
    if (!existsSync(script)) {
        logger.warn({
            script
        }, 'emoji sync bundle missing, run `npm run emojis:sync`');
        return;
    }
    const running = runningSyncPid();
    if (running !== null) {
        logger.info({
            pid: running
        }, 'emoji sync already running, leaving it to finish');
        return;
    }
    const child = spawn(process.execPath, [
        script
    ], {
        env: process.env,
        stdio: [
            'ignore',
            'pipe',
            'pipe'
        ]
    });
    if (child.pid) writeFileSync(lockPath(), String(child.pid));
    const timer = setTimeout(()=>{
        logger.warn('emoji sync took too long, killing it');
        child.kill('SIGTERM');
    }, SYNC_TIMEOUT_MS);
    timer.unref?.();
    let output = '';
    child.stdout?.on('data', (chunk)=>{
        output += chunk.toString();
    });
    child.stderr?.on('data', (chunk)=>{
        output += chunk.toString();
    });
    child.on('exit', (code, signal)=>{
        clearTimeout(timer);
        rmSync(lockPath(), {
            force: true
        });
        if (code !== 0) {
            logger.error({
                code,
                signal,
                tail: output.trim().split('\n').slice(-3)
            }, 'emoji sync stopped');
            return;
        }
        void loadEmojiMap().then((map)=>{
            setEmojiCache(map);
            logger.info({
                count: Object.keys(map).length
            }, 'emoji art refreshed');
        }).catch((err)=>logger.warn({
                err
            }, 'emoji cache reload failed'));
    });
}

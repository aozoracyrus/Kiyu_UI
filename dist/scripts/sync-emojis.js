import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertRuntimeEnv, env } from '../src/config/env.js';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { allEmojis, removeEmoji, upsertEmoji } from '../src/db/repositories/emojiRepo.js';
import { logger } from '../src/core/logger.js';
import { EMOJI_ART_VERSION } from '../src/ui/theme.js';
import { EMOJI_ASSETS } from './emoji/assets.js';
import { emojiUploadPayload } from './emoji/payload.js';
import { reuploadReason } from './emoji/resync.js';
import { fitToCanvas } from './emoji/fit.js';
import { renderEmojiPng } from './emoji/render.js';
const API = 'https://discord.com/api/v10';
const OUT_DIR = join(process.cwd(), 'assets', 'emojis', 'generated');
const MANIFEST = join(process.cwd(), 'assets', 'emojis', 'manifest.json');
const GENERATED = join(process.cwd(), 'assets', 'emojis', 'generated.json');
const ASSETS_DIR = join(process.cwd(), 'assets');
const sleep = (ms)=>new Promise((resolve)=>setTimeout(resolve, ms));
function codepoint(unicode) {
    const first = Array.from(unicode)[0] ?? '';
    return first.codePointAt(0)?.toString(16) ?? '';
}
async function discord(path, init = {}) {
    for(let attempt = 0; attempt < 3; attempt++){
        const response = await fetch(`${API}${path}`, {
            ...init,
            headers: {
                Authorization: `Bot ${env.DISCORD_TOKEN}`,
                ...init.headers ?? {}
            }
        });
        if (response.status === 429) {
            const body = await response.json();
            const wait = Math.min(30, Math.max(1, body.retry_after ?? 1));
            logger.warn({
                wait
            }, 'rate limited by discord');
            await sleep(wait * 1000);
            continue;
        }
        if (!response.ok) {
            throw new Error(`${init.method ?? 'GET'} ${path} -> ${response.status} ${await response.text()}`);
        }
        // DELETE returns 204 with no body; parsing that as JSON throws.
        const text = await response.text();
        return text ? JSON.parse(text) : undefined;
    }
    throw new Error(`rate limited too many times: ${path}`);
}
/**
 * Report drift without touching Discord. Mongo is optional: when it is unreachable only
 * missing emojis are reported, because the stored sha256 is what detects changed art.
 */ async function runCheck(rendered) {
    const existing = await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis`);
    const byName = new Map(existing.items.map((item)=>[
            item.name,
            item
        ]));
    let stored = new Map();
    let connected = false;
    try {
        await connectDb();
        connected = true;
        stored = new Map((await allEmojis()).map((asset)=>[
                asset.name,
                {
                    emojiId: asset.emojiId,
                    sha256: asset.sha256,
                    animated: asset.animated
                }
            ]));
    } catch (err) {
        console.log(`check: mongo unavailable (${err instanceof Error ? err.message : String(err)}), presence only`);
    }
    try {
        console.log(`check: ${rendered.length} assets vs ${existing.items.length} Discord emojis${connected ? ' and mongo' : ''}`);
        let drift = 0;
        for (const asset of rendered){
            const reason = !byName.has(asset.name) ? 'missing' : reuploadReason(stored.get(asset.name), asset, false) ?? 'ok';
            if (reason === 'ok') continue;
            drift += 1;
            console.log(`${asset.name}\t${reason}`);
        }
        console.log(`${rendered.length} assets, ${drift} out of sync`);
    } finally{
        if (connected) await disconnectDb();
    }
}
async function main() {
    const args = new Set(process.argv.slice(2));
    const listOnly = args.has('--list');
    const dryRun = args.has('--dry-run') || args.has('--generate-only');
    const argv = process.argv.slice(2);
    const forceIndex = argv.indexOf('--force');
    const force = forceIndex >= 0;
    const forceNames = force ? argv.slice(forceIndex + 1).filter((arg)=>!arg.startsWith('--')) : [];
    const shouldForce = (name)=>force && (forceNames.length === 0 || forceNames.includes(name));
    console.log('sync: rendering emoji assets...');
    await mkdir(OUT_DIR, {
        recursive: true
    });
    const rendered = [];
    for (const spec of EMOJI_ASSETS){
        const animated = spec.file?.endsWith('.gif') ?? false;
        const raw = spec.file ? await readFile(join(ASSETS_DIR, spec.file)) : renderEmojiPng(spec);
        // Frames of the animated spin emoji must keep their framing; everything else is
        // grown to touch the canvas so Discord's fixed emoji size shows it as large as possible.
        const image = animated ? raw : fitToCanvas(raw);
        const mime = animated ? 'image/gif' : 'image/png';
        await writeFile(join(OUT_DIR, `${spec.name}.${animated ? 'gif' : 'png'}`), image);
        rendered.push({
            name: spec.name,
            image,
            mime,
            animated,
            sha256: createHash('sha256').update(image).digest('hex')
        });
    }
    await writeFile(MANIFEST, `${JSON.stringify({
        generatedAt: new Date().toISOString(),
        note: 'Slot symbols and giveaway icons use vendored Twemoji artwork (CC-BY 4.0, see vendor/twemoji/CREDIT.md); coin faces are built from assets/coin/avatar.png; all other artwork is generated procedurally by scripts/emoji/render.ts.',
        emojis: EMOJI_ASSETS.map((spec)=>({
                name: spec.name,
                unicode: spec.unicode,
                codepoint: codepoint(spec.unicode),
                keywords: spec.keywords,
                source: spec.file ? spec.file.startsWith('coin/') ? 'coin' : 'twemoji' : 'procedural',
                shape: spec.shape
            }))
    }, null, 2)}\n`, 'utf8');
    logger.info({
        count: rendered.length,
        dir: OUT_DIR,
        manifest: MANIFEST
    }, 'emoji assets rendered');
    console.log(`sync: ${rendered.length} assets rendered`);
    if (listOnly) {
        for (const spec of EMOJI_ASSETS)console.log(`${spec.name}\t${spec.shape}\t${spec.unicode}\t${spec.keywords.join(',')}`);
        if (env.DISCORD_TOKEN && env.DISCORD_CLIENT_ID) {
            const existing = await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis`);
            console.log(`\nRegistered application emojis: ${existing.items.length}`);
            for (const item of existing.items)console.log(`  ${item.name}\t${item.id}`);
        }
        return;
    }
    if (dryRun) return;
    assertRuntimeEnv();
    if (args.has('--check')) {
        await runCheck(rendered);
        return;
    }
    console.log('sync: connecting to MongoDB...');
    await connectDb();
    try {
        const existing = await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis`);
        const byName = new Map(existing.items.map((item)=>[
                item.name,
                item
            ]));
        const stored = new Map((await allEmojis()).map((asset)=>[
                asset.name,
                {
                    emojiId: asset.emojiId,
                    sha256: asset.sha256,
                    animated: asset.animated
                }
            ]));
        const emojis = {};
        const failures = [];
        let uploaded = 0;
        for (const asset of rendered){
            let id = byName.get(asset.name)?.id;
            const reason = reuploadReason(stored.get(asset.name), asset, shouldForce(asset.name));
            if (id && reason) {
                logger.info({
                    name: asset.name,
                    reason
                }, 're-uploading application emoji');
                await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis/${id}`, {
                    method: 'DELETE'
                }).catch((err)=>{
                    logger.warn({
                        err,
                        name: asset.name
                    }, 'emoji delete failed, uploading anyway');
                });
                id = undefined;
            }
            if (!id) {
                try {
                    const created = await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis`, {
                        method: 'POST',
                        ...emojiUploadPayload(asset.name, asset.image, asset.mime)
                    });
                    id = created.id;
                    uploaded += 1;
                    logger.info({
                        name: asset.name,
                        id
                    }, 'emoji uploaded');
                } catch (err) {
                    // Keep the bot bootable: drop the row so the emoji falls back to its unicode glyph.
                    failures.push(asset.name);
                    logger.error({
                        err,
                        name: asset.name
                    }, 'emoji upload failed');
                    await removeEmoji(asset.name);
                    continue;
                }
            }
            emojis[asset.name] = {
                id,
                animated: asset.animated,
                sha256: asset.sha256,
                source: 'generated'
            };
            await upsertEmoji({
                name: asset.name,
                emojiId: id,
                animated: asset.animated,
                source: 'generated',
                sha256: asset.sha256,
                artVersion: EMOJI_ART_VERSION,
                uploadedAt: new Date()
            });
        }
        await writeFile(GENERATED, `${JSON.stringify({
            generatedAt: new Date().toISOString(),
            emojis
        }, null, 2)}\n`, 'utf8');
        logger.info({
            count: Object.keys(emojis).length,
            manifest: GENERATED
        }, 'emoji manifest written');
        console.log(`sync: ${uploaded} uploaded, ${Object.keys(emojis).length} in sync`);
        if (failures.length > 0) {
            console.error(`sync: failed to upload ${failures.length}: ${failures.join(', ')}`);
            if (args.has('--strict')) process.exitCode = 1;
        }
    } finally{
        await disconnectDb();
    }
}
main().catch((err)=>{
    console.error('emoji sync failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
});

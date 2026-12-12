import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertRuntimeEnv, env } from '../src/config/env.js';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { allEmojis, upsertEmoji } from '../src/db/repositories/emojiRepo.js';
import { logger } from '../src/core/logger.js';
import { EMOJI_ASSETS } from './emoji/assets.js';
import { emojiUploadPayload } from './emoji/payload.js';
import { reuploadReason } from './emoji/resync.js';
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
        return await response.json();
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
        const image = spec.file ? await readFile(join(ASSETS_DIR, spec.file)) : renderEmojiPng(spec);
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
                });
                id = undefined;
            }
            if (!id) {
                const created = await discord(`/applications/${env.DISCORD_CLIENT_ID}/emojis`, {
                    method: 'POST',
                    ...emojiUploadPayload(asset.name, asset.image, asset.mime)
                });
                id = created.id;
                logger.info({
                    name: asset.name,
                    id
                }, 'emoji uploaded');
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
    } finally{
        await disconnectDb();
    }
}
main().catch((err)=>{
    console.error('emoji sync failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
});

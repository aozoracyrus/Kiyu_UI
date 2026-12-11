import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { logger } from './logger.js';
export async function collectFiles(dir) {
    const out = [];
    const entries = await readdir(dir, {
        withFileTypes: true
    });
    for (const entry of entries){
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...await collectFiles(full));
            continue;
        }
        const ext = extname(entry.name);
        if ((ext === '.js' || ext === '.ts') && !entry.name.endsWith('.d.ts') && !entry.name.includes('.test.')) {
            out.push(full);
        }
    }
    return out;
}
export async function loadCommands(dir) {
    const commands = [];
    for (const file of (await collectFiles(dir))){
        const mod = await import(pathToFileURL(file).href);
        const command = mod.default;
        if (!command?.data || typeof command.execute !== 'function') {
            logger.warn({
                file
            }, 'skipping invalid command module');
            continue;
        }
        commands.push(command);
    }
    return commands;
}
export async function loadEvents(dir, client) {
    const emitter = client;
    for (const file of (await collectFiles(dir))){
        const mod = await import(pathToFileURL(file).href);
        const event = mod.default;
        if (!event?.name || typeof event.execute !== 'function') {
            logger.warn({
                file
            }, 'skipping invalid event module');
            continue;
        }
        const listener = (...args)=>{
            void event.execute(...args).catch((err)=>{
                logger.error({
                    err,
                    event: event.name
                }, 'event handler failed');
            });
        };
        if (event.once) emitter.once(event.name, listener);
        else emitter.on(event.name, listener);
    }
}

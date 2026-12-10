import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Client } from 'discord.js';
import type { BotEvent, Command } from '../types/index.js';
import { logger } from './logger.js';

export async function collectFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectFiles(full)));
      continue;
    }
    const ext = extname(entry.name);
    if ((ext === '.js' || ext === '.ts') && !entry.name.endsWith('.d.ts') && !entry.name.includes('.test.')) {
      out.push(full);
    }
  }
  return out;
}

export async function loadCommands(dir: string): Promise<Command[]> {
  const commands: Command[] = [];
  for (const file of await collectFiles(dir)) {
    const mod = (await import(pathToFileURL(file).href)) as { default?: Command };
    const command = mod.default;
    if (!command?.data || typeof command.execute !== 'function') {
      logger.warn({ file }, 'skipping invalid command module');
      continue;
    }
    commands.push(command);
  }
  return commands;
}

interface Emitter {
  on(event: string, listener: (...args: never[]) => void): unknown;
  once(event: string, listener: (...args: never[]) => void): unknown;
}

export async function loadEvents(dir: string, client: Client): Promise<void> {
  const emitter = client as unknown as Emitter;
  for (const file of await collectFiles(dir)) {
    const mod = (await import(pathToFileURL(file).href)) as { default?: BotEvent };
    const event = mod.default;
    if (!event?.name || typeof event.execute !== 'function') {
      logger.warn({ file }, 'skipping invalid event module');
      continue;
    }
    const listener = (...args: never[]): void => {
      void event.execute(...args).catch((err: unknown) => {
        logger.error({ err, event: event.name }, 'event handler failed');
      });
    };
    if (event.once) emitter.once(event.name, listener);
    else emitter.on(event.name, listener);
  }
}

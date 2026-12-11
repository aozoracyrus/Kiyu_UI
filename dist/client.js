import { Client, Collection } from 'discord.js';
import { CooldownManager } from './core/cooldowns.js';
import { DedupeCache } from './core/dedupe.js';
export class KiyuClient extends Client {
    commands = new Collection();
    cooldowns = new CooldownManager();
    dedupe = new DedupeCache();
}

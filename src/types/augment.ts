import type { Collection } from 'discord.js';
import type { Command } from './index.js';
import type { CooldownManager } from '../core/cooldowns.js';
import type { DedupeCache } from '../core/dedupe.js';

declare module 'discord.js' {
  interface Client {
    commands: Collection<string, Command>;
    cooldowns: CooldownManager;
    dedupe: DedupeCache;
  }
}

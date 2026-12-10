import { Client, Collection } from 'discord.js';
import { CooldownManager } from './core/cooldowns.js';
import { DedupeCache } from './core/dedupe.js';
import type { Command } from './types/index.js';

export class KiyuClient extends Client {
  public override readonly commands = new Collection<string, Command>();
  public override readonly cooldowns = new CooldownManager();
  public override readonly dedupe = new DedupeCache();
}

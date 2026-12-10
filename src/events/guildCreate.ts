import { Events, type Guild } from 'discord.js';
import { ensureConfig } from '../db/repositories/guildConfigRepo.js';
import { logger } from '../core/logger.js';

export default {
  name: Events.GuildCreate,
  async execute(guild: Guild): Promise<void> {
    await ensureConfig(guild.id);
    logger.info({ guildId: guild.id, name: guild.name }, 'guild joined; config ensured');
  },
};

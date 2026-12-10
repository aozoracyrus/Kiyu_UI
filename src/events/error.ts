import { Events } from 'discord.js';
import { logger } from '../core/logger.js';

export default {
  name: Events.Error,
  async execute(error: Error): Promise<void> {
    logger.error({ err: error }, 'discord client error');
  },
};

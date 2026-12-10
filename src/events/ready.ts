import { ActivityType, Events, type Client } from 'discord.js';
import { logger } from '../core/logger.js';
import { warmEmojiCache } from '../core/emojiBoot.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client: Client<true>): Promise<void> {
    const count = await warmEmojiCache();
    client.user.setPresence({
      status: 'online',
      activities: [{ name: '/help', type: ActivityType.Watching }],
    });
    logger.info(
      { tag: client.user.tag, guilds: client.guilds.cache.size, emojis: count },
      'Kiyu UI online',
    );
  },
};

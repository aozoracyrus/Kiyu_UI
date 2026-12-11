import { ActivityType, Events } from 'discord.js';
import { logger } from '../core/logger.js';
import { warmEmojiCache } from '../core/emojiBoot.js';
import { resumeGiveaways } from '../services/giveaway/giveawayService.js';
export default {
    name: Events.ClientReady,
    once: true,
    async execute (client) {
        const count = await warmEmojiCache();
        const giveaways = await resumeGiveaways(client).catch((err)=>{
            logger.warn({
                err
            }, 'failed to resume giveaways');
            return 0;
        });
        client.user.setPresence({
            status: 'online',
            activities: [
                {
                    name: '/help',
                    type: ActivityType.Watching
                }
            ]
        });
        logger.info({
            tag: client.user.tag,
            guilds: client.guilds.cache.size,
            emojis: count,
            giveaways
        }, 'Kiyu UI online');
    }
};

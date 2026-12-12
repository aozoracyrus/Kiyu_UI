import { ActivityType, Events } from 'discord.js';
import { logger } from '../core/logger.js';
import { syncCommands } from '../core/commandSync.js';
import { warmEmojiCache } from '../core/emojiBoot.js';
import { syncEmojiArt } from '../core/emojiArt.js';
import { resumeGiveaways } from '../services/giveaway/giveawayService.js';
export default {
    name: Events.ClientReady,
    once: true,
    async execute (client) {
        let count = await warmEmojiCache();
        if (await syncEmojiArt()) count = await warmEmojiCache();
        const sync = await syncCommands(client).catch((err)=>{
            logger.warn({
                err
            }, 'command sync failed');
            return null;
        });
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
            giveaways,
            commands: sync?.registered,
            commandsSynced: sync?.deploy ?? false,
            missingCommands: sync?.missing
        }, 'Kiyu UI online');
    }
};

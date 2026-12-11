import { Events } from 'discord.js';
import { logger } from '../core/logger.js';
export default {
    name: Events.Error,
    async execute (error) {
        logger.error({
            err: error
        }, 'discord client error');
    }
};

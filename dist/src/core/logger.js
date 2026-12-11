import pino from 'pino';
import { env } from '../config/env.js';
const usePretty = env.NODE_ENV === 'development';
export const logger = pino({
    level: env.LOG_LEVEL,
    ...usePretty ? {
        transport: {
            target: 'pino-pretty',
            options: {
                colorize: true,
                translateTime: 'SYS:HH:MM:ss',
                ignore: 'pid,hostname'
            }
        }
    } : {},
    redact: {
        paths: [
            'token',
            '*.token',
            'apiKey',
            '*.apiKey',
            'password',
            '*.password',
            'DISCORD_TOKEN'
        ],
        censor: '[redacted]'
    }
});

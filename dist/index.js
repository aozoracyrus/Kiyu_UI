import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GatewayIntentBits, Options, Partials } from 'discord.js';
import { DEFAULT_AI_MODEL, isLegacyModel } from './config/aiModels.js';
import { assertRuntimeEnv, env } from './config/env.js';
import { KiyuClient } from './client.js';
import { connectDb, disconnectDb } from './db/connection.js';
import { loadCommands, loadEvents } from './core/loader.js';
import { logger } from './core/logger.js';
import { sweepPendingBets } from './db/repositories/pendingBetRepo.js';
import { payStore } from './services/economy/payConfirm.js';
import { blackjackStore } from './services/gambling/blackjack/store.js';
import { stopGiveawayTimers, sweepOverdueGiveaways } from './services/giveaway/giveawayService.js';
const root = dirname(fileURLToPath(import.meta.url));
const HOUSEKEEPING_MS = 60_000;
async function main() {
    assertRuntimeEnv();
    await connectDb();
    const refunded = await sweepPendingBets();
    if (refunded > 0) logger.warn({
        refunded
    }, 'refunded abandoned pending bets');
    const client = new KiyuClient({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMembers,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent
        ],
        partials: [
            Partials.Channel
        ],
        allowedMentions: {
            parse: [],
            repliedUser: false
        },
        makeCache: Options.cacheWithLimits({
            MessageManager: 10,
            GuildMemberManager: 100,
            PresenceManager: 0,
            ReactionManager: 0,
            GuildStickerManager: 0,
            GuildInviteManager: 0,
            ThreadMemberManager: 0
        })
    });
    for (const command of (await loadCommands(join(root, 'commands')))){
        client.commands.set(command.data.name, command);
    }
    await loadEvents(join(root, 'events'), client);
    if (isLegacyModel(env.GEMINI_MODEL)) {
        logger.warn({
            model: env.GEMINI_MODEL,
            fallback: DEFAULT_AI_MODEL
        }, 'legacy Gemini model configured');
    }
    logger.info({
        node: process.version,
        commands: client.commands.size,
        model: env.GEMINI_MODEL,
        ai: env.AI_ENABLED
    }, 'modules loaded');
    const housekeeping = setInterval(()=>{
        client.cooldowns.prune();
        payStore.prune();
        blackjackStore.prune();
        void sweepOverdueGiveaways().catch((err)=>logger.warn({
                err
            }, 'giveaway sweep failed'));
    }, HOUSEKEEPING_MS);
    housekeeping.unref();
    let shuttingDown = false;
    const shutdown = async (signal)=>{
        if (shuttingDown) return;
        shuttingDown = true;
        logger.info({
            signal
        }, 'shutting down');
        clearInterval(housekeeping);
        stopGiveawayTimers();
        await client.destroy();
        await disconnectDb();
        process.exit(0);
    };
    process.on('SIGINT', ()=>void shutdown('SIGINT'));
    process.on('SIGTERM', ()=>void shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason)=>logger.error({
            err: reason
        }, 'unhandled rejection'));
    await client.login(env.DISCORD_TOKEN);
}
main().catch((err)=>{
    logger.fatal({
        err
    }, 'startup failed');
    process.exit(1);
});

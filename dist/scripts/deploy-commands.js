import { REST, Routes } from 'discord.js';
import { assertRuntimeEnv, env } from '../src/config/env.js';
import { commands } from '../src/generated/registry.js';
import { logger } from '../src/core/logger.js';
async function main() {
    assertRuntimeEnv();
    const body = commands.map((c)=>c.data.toJSON());
    const rest = new REST().setToken(env.DISCORD_TOKEN);
    if (env.DEV_GUILD_ID) {
        await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID), {
            body
        });
        logger.info({
            count: body.length,
            guildId: env.DEV_GUILD_ID
        }, 'guild commands deployed');
        return;
    }
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), {
        body
    });
    logger.info({
        count: body.length,
        scope: 'global'
    }, 'global commands deployed');
}
main().catch((err)=>{
    logger.fatal({
        err
    }, 'command deployment failed');
    process.exit(1);
});

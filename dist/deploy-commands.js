import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REST, Routes } from 'discord.js';
import { assertRuntimeEnv, env } from '../src/config/env.js';
import { loadCommands } from '../src/core/loader.js';
import { logger } from '../src/core/logger.js';
const here = dirname(fileURLToPath(import.meta.url));
async function main() {
    assertRuntimeEnv();
    const commands = await loadCommands(join(here, '..', 'src', 'commands'));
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

import { REST, Routes } from 'discord.js';
import { env } from '../config/env.js';
import { commands } from '../generated/registry.js';
import { logger } from './logger.js';
/** Compare the local command list with what Discord currently has registered. */ export function planSync(local, remote) {
    const remoteSet = new Set(remote);
    const localSet = new Set(local);
    const missing = local.filter((name)=>!remoteSet.has(name));
    const stale = remote.filter((name)=>!localSet.has(name));
    return {
        deploy: missing.length > 0 || stale.length > 0,
        missing,
        stale
    };
}
/**
 * Keep Discord's command picker in step with the code. Without this a new command such as
 * `/say` stays invisible until someone runs `deploy-commands` by hand.
 */ export async function syncCommands(_client) {
    const body = commands.map((command)=>command.data.toJSON());
    const local = body.map((command)=>command.name).sort();
    const route = env.DEV_GUILD_ID ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID) : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
    const scope = env.DEV_GUILD_ID ? 'guild' : 'global';
    const rest = new REST().setToken(env.DISCORD_TOKEN);
    const remote = await rest.get(route);
    const plan = planSync(local, remote.map((command)=>command.name));
    if (plan.deploy) {
        await rest.put(route, {
            body
        });
        logger.info({
            scope,
            count: body.length,
            ...plan
        }, 'slash commands re-registered');
    }
    return {
        ...plan,
        scope,
        registered: body.length
    };
}

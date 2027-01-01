import { REST, Routes } from 'discord.js';
import type { Command } from './commandLoader';

function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name} in the .env file.`);
    return value;
}

/** Sends the command list to Discord. With a guild id the commands appear at once in that server only. */
export async function registerCommands(commands: Iterable<Command>): Promise<void> {
    const rest = new REST({ version: '10' }).setToken(required('DISCORD_TOKEN'));
    const clientId = required('DISCORD_CLIENT_ID');
    const guildId = process.env.DISCORD_GUILD_ID;

    await rest.put(
        guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId),
        { body: [...commands].map(command => command.data.toJSON()) }
    );
}

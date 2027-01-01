import { readdirSync } from 'fs';
import { extname, join } from 'path';
import type { ButtonInteraction, ChatInputCommandInteraction, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

export interface Command {
    data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
    execute(interaction: ChatInputCommandInteraction): Promise<unknown>;
    /** Handles the buttons whose id starts with the name of the command and a colon. */
    button?(interaction: ButtonInteraction): Promise<unknown>;
}

/** Loads every file in the commands folder, and fails early on a broken or repeated command. */
export function loadCommands(folder = join(__dirname, 'commands')): Map<string, Command> {
    const commands = new Map<string, Command>();

    for (const file of readdirSync(folder)) {
        if (!['.ts', '.js'].includes(extname(file)) || file.endsWith('.d.ts')) continue;

        const command = require(join(folder, file)) as Partial<Command>;
        if (!command.data || !command.execute) {
            throw new Error(`${file} must export data and execute.`);
        }
        if (commands.has(command.data.name)) {
            throw new Error(`Two files define /${command.data.name}.`);
        }
        commands.set(command.data.name, command as Command);
    }

    return commands;
}

import { RCON } from 'minecraft-server-util';
import { minecraft } from './config';

const TIMEOUT_MS = 3000;

function withTimeout<T>(work: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('The Minecraft server did not answer in time.')), TIMEOUT_MS);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Runs commands in order over one new connection, and returns what the server answered. */
export async function runRcon(commands: string[], target = minecraft): Promise<string[]> {
    if (!target.rconPassword) throw new Error('RCON_PASSWORD is not set.');

    const client = new RCON();
    // Without a listener, a dropped connection would crash the bot.
    client.on('error', () => {});
    try {
        await withTimeout(client.connect(target.host, target.rconPort));
        await withTimeout(client.login(target.rconPassword, { timeout: TIMEOUT_MS }));
        const answers: string[] = [];
        for (const command of commands) {
            answers.push(stripColors(await withTimeout(client.execute(command))));
        }
        return answers;
    } finally {
        client.close();
    }
}

export function stripColors(text: string): string {
    return text.replace(/§./g, '');
}

const BLOCKED = new Set([
    'stop', 'restart', 'reload', 'op', 'deop', 'ban', 'ban-ip', 'pardon', 'pardon-ip',
    'whitelist', 'save-off', 'execute', 'function'
]);

/** Names the blocked command, or null when the text may run. */
export function blockedCommand(text: string): string | null {
    const name = text.trim().replace(/^\/+/, '').split(/\s+/)[0].toLowerCase().replace(/^[^:]+:/, '');
    return BLOCKED.has(name) ? name : null;
}

/** Turns a Discord message into one safe line of Minecraft chat. */
export function toMinecraftChat(author: string, content: string): string {
    const clean = (text: string) => text
        .replace(/<@[!&]?\d+>/g, '[mention]')
        .replace(/<#\d+>/g, '[channel]')
        .replace(/<a?:(\w+):\d+>/g, ':$1:')
        .replace(/[\p{Cc}\p{Cf}§]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return `say [Discord] ${clean(author).slice(0, 32)}: ${clean(content).slice(0, 200)}`;
}

import type { Client, Guild } from 'discord.js';
import { status } from 'minecraft-server-util';
import { minecraft } from './config';
import { JsonStore } from './jsonStore';

// Discord allows two channel renames in ten minutes, so checking more often would only build a queue.
export const CHECK_INTERVAL_MS = 5 * 60_000;
const WEEK_MS = 7 * 86_400_000;

export interface ServerCheck {
    timestamp: number;
    online: boolean;
    players?: number;
    maxPlayers?: number;
}

const history = new JsonStore<ServerCheck[]>('serverHistory.json');
export const statusChannels = new JsonStore<{ guildId: string; channelId: string }>('statusChannels.json');

export async function checkServer(timeout = 3000): Promise<ServerCheck> {
    try {
        const { players } = await status(minecraft.host, minecraft.port, { timeout });
        return { timestamp: Date.now(), online: true, players: players.online, maxPlayers: players.max };
    } catch {
        return { timestamp: Date.now(), online: false };
    }
}

export function loadHistory(): ServerCheck[] {
    return history.get('checks') ?? [];
}

export function recordCheck(check: ServerCheck): void {
    const recent = loadHistory().filter(old => old.timestamp > check.timestamp - WEEK_MS);
    history.set('checks', [...recent, check]);
}

export function summarize(checks: ServerCheck[], since: number) {
    const window = checks.filter(check => check.timestamp > since);
    const online = window.filter(check => check.online);
    const players = online.map(check => check.players ?? 0);
    return {
        checks: window.length,
        uptime: window.length ? (online.length / window.length) * 100 : null,
        average: players.length ? players.reduce((sum, count) => sum + count, 0) / players.length : 0,
        peak: Math.max(0, ...players)
    };
}

export function statusName(check: ServerCheck): string {
    return check.online ? `🟢 למעלה (${check.players}/${check.maxPlayers})` : '🔴 למטה';
}

export async function updateStatusChannel(guild: Guild, check: ServerCheck): Promise<void> {
    const entry = statusChannels.get(guild.id);
    if (!entry) return;

    const channel = await guild.channels.fetch(entry.channelId).catch(() => null);
    const name = statusName(check);
    if (channel && channel.name !== name) await channel.setName(name);
}

/** Checks the server on a timer, records the result and updates every status channel. */
export function startMonitor(client: Client): () => void {
    const run = async () => {
        try {
            const check = await checkServer();
            recordCheck(check);
            for (const guild of client.guilds.cache.values()) {
                updateStatusChannel(guild, check).catch(error => console.error('Could not update the status channel:', error));
            }
        } catch (error) {
            console.error('The server check failed:', error);
        }
    };
    void run();
    const timer = setInterval(run, CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
}

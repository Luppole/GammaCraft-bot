import type { Client } from 'discord.js';
import { roles } from './config';
import { setLongTimeout } from './duration';
import { JsonStore } from './jsonStore';

interface Mute {
    guildId: string;
    userId: string;
    until: number;
}

const mutes = new JsonStore<Mute>('mutes.json');
const timers = new Map<string, { cancel(): void }>();

/** Ends a mute at its time, also when the bot restarts before then. */
export function scheduleUnmute(client: Client, mute: Mute): void {
    const key = `${mute.guildId}-${mute.userId}`;
    mutes.set(key, mute);
    timers.get(key)?.cancel();
    timers.set(key, setLongTimeout(async () => {
        try {
            const guild = await client.guilds.fetch(mute.guildId);
            const member = await guild.members.fetch(mute.userId).catch(() => null);
            await member?.roles.remove(roles.muted, 'The mute ran out');
            clearMute(mute.guildId, mute.userId);
        } catch (error) {
            console.error('Could not end a mute:', error);
        }
    }, mute.until - Date.now()));
}

export function clearMute(guildId: string, userId: string): void {
    const key = `${guildId}-${userId}`;
    timers.get(key)?.cancel();
    timers.delete(key);
    mutes.delete(key);
}

export function resumeMutes(client: Client): void {
    for (const mute of mutes.values()) scheduleUnmute(client, mute);
}

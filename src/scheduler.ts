import type { Client } from 'discord.js';
import { ScheduledMessageDAO, type ScheduledMessage } from './dao';
import { setLongTimeout } from './duration';

const HOUR_MS = 3_600_000;
const timers = new Map<string, { cancel(): void }>();
const keyOf = (guildId: string, name: string) => `${guildId}-${name}`;

/**
 * Time until the next send. It counts from the last send, so a restart does not start the wait again.
 * A message that came due while the bot was off goes out after a minute.
 */
export function nextDelay(message: Pick<ScheduledMessage, 'lastSent' | 'intervalHours'>, now = Date.now()): number {
    return Math.max(60_000, message.lastSent + message.intervalHours * HOUR_MS - now);
}

export function startSchedule(client: Client, message: ScheduledMessage): void {
    cancelSchedule(message.guildId, message.name);
    const timer = setLongTimeout(async () => {
        const sent = { ...message, lastSent: Date.now() };
        try {
            const channel = await client.channels.fetch(message.channelId);
            if (channel?.isSendable()) await channel.send(message.message);
            await ScheduledMessageDAO.updateLastSent(message.guildId, message.name, sent.lastSent);
        } catch (error) {
            console.error(`Could not send the scheduled message "${message.name}":`, error);
        }
        // It may have been stopped while it was being sent.
        if (timers.has(keyOf(message.guildId, message.name))) startSchedule(client, sent);
    }, nextDelay(message));
    timers.set(keyOf(message.guildId, message.name), timer);
}

export function cancelSchedule(guildId: string, name: string): void {
    timers.get(keyOf(guildId, name))?.cancel();
    timers.delete(keyOf(guildId, name));
}

export async function startAllSchedules(client: Client): Promise<void> {
    for (const guild of client.guilds.cache.values()) {
        for (const message of await ScheduledMessageDAO.getGuildScheduledMessages(guild.id)) {
            if (message.active) startSchedule(client, message);
        }
    }
}

export function cancelAllSchedules(): void {
    for (const timer of timers.values()) timer.cancel();
    timers.clear();
}

import { randomUUID } from 'crypto';
import type { Client } from 'discord.js';
import { setLongTimeout } from './duration';
import { JsonStore } from './jsonStore';

export interface Reminder {
    id: string;
    userId: string;
    channelId: string;
    text: string;
    at: number;
}

export const MAX_REMINDERS = 10;
const reminders = new JsonStore<Reminder>('reminders.json');
const timers = new Map<string, { cancel(): void }>();

export function listReminders(userId: string): Reminder[] {
    return reminders.values().filter(reminder => reminder.userId === userId).sort((a, b) => a.at - b.at);
}

export function addReminder(client: Client, reminder: Omit<Reminder, 'id'>): Reminder {
    const saved = { ...reminder, id: randomUUID() };
    reminders.set(saved.id, saved);
    start(client, saved);
    return saved;
}

/** Cancels a reminder by its place in the user's list, counted from 1. */
export function cancelReminder(userId: string, place: number): Reminder | null {
    const reminder = listReminders(userId)[place - 1];
    if (!reminder) return null;
    remove(reminder.id);
    return reminder;
}

/** Starts every saved reminder again. One that came due while the bot was off goes out now. */
export function resumeReminders(client: Client): void {
    for (const reminder of reminders.values()) start(client, reminder);
}

export function stopReminders(): void {
    for (const timer of timers.values()) timer.cancel();
    timers.clear();
}

function remove(id: string): void {
    timers.get(id)?.cancel();
    timers.delete(id);
    reminders.delete(id);
}

function start(client: Client, reminder: Reminder): void {
    timers.set(reminder.id, setLongTimeout(async () => {
        try {
            const channel = await client.channels.fetch(reminder.channelId);
            if (channel?.isSendable()) {
                await channel.send({
                    content: `⏰ <@${reminder.userId}> ${reminder.text}`,
                    allowedMentions: { users: [reminder.userId] }
                });
            }
        } catch (error) {
            console.error('Could not send a reminder:', error);
        } finally {
            remove(reminder.id);
        }
    }, reminder.at - Date.now()));
}

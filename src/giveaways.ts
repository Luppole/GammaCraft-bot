import { randomInt } from 'crypto';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
    type Client, type Guild, type MessageCreateOptions, type SendableChannels
} from 'discord.js';
import { setLongTimeout } from './duration';
import { JsonStore } from './jsonStore';

export interface Giveaway {
    /** The id of the message with the join button. */
    id: string;
    guildId: string;
    channelId: string;
    hostId: string;
    prize: string;
    winnerCount: number;
    minLevel: number;
    endsAt: number;
    entrants: string[];
    /** Missing until the draw. Empty when nobody could win. */
    winners?: string[];
    /** Winners that a reroll replaced. They can't win this giveaway again. */
    replaced?: string[];
    /** Whether the channel knows the winners. */
    announced?: boolean;
}

export const MAX_GIVEAWAYS = 10;
export const BUTTON_ID = 'giveaway:join';
const KEEP_MS = 30 * 86_400_000;
const UNKNOWN_MEMBER = 10007;

const giveaways = new JsonStore<Giveaway>('giveaways.json');
const timers = new Map<string, { cancel(): void }>();
const ending = new Set<string>();

const inGuild = (guildId: string) => giveaways.values().filter(giveaway => giveaway.guildId === guildId);

/** Giveaways that members can still join, the next one to end first. */
export function runningGiveaways(guildId: string): Giveaway[] {
    return inGuild(guildId).filter(giveaway => !giveaway.winners).sort((a, b) => a.endsAt - b.endsAt);
}

/** Giveaways with a draw in the last 30 days, the latest first. */
export function finishedGiveaways(guildId: string): Giveaway[] {
    return inGuild(guildId).filter(giveaway => giveaway.winners).sort((a, b) => b.endsAt - a.endsAt);
}

export async function startGiveaway(
    client: Client, channel: SendableChannels, details: Omit<Giveaway, 'id' | 'channelId' | 'entrants'>
): Promise<Giveaway> {
    const draft = { ...details, id: '', channelId: channel.id, entrants: [] };
    const message = await channel.send(giveawayMessage(draft));
    const giveaway = { ...draft, id: message.id };
    giveaways.set(giveaway.id, giveaway);
    plan(client, giveaway);
    return giveaway;
}

/** Adds a member, or takes them out when they are in already. Returns null when it is over. */
export function toggleEntry(id: string, userId: string): { giveaway: Giveaway; joined: boolean } | null {
    const giveaway = openGiveaway(id);
    if (!giveaway) return null;
    const joined = !giveaway.entrants.includes(userId);
    giveaway.entrants = joined
        ? [...giveaway.entrants, userId]
        : giveaway.entrants.filter(entrant => entrant !== userId);
    giveaways.set(id, giveaway);
    return { giveaway, joined };
}

/** The giveaway of a message, unless its time is up or its draw has begun. */
export function openGiveaway(id: string): Giveaway | null {
    const giveaway = giveaways.get(id);
    return giveaway && !giveaway.winners && !ending.has(id) && giveaway.endsAt > Date.now() ? giveaway : null;
}

/** Draws the winners and tells the channel. Does nothing for a giveaway that is already done. */
export async function endGiveaway(client: Client, id: string): Promise<Giveaway | null> {
    const giveaway = giveaways.get(id);
    if (!giveaway || giveaway.announced || ending.has(id)) return null;
    ending.add(id);
    try {
        timers.get(id)?.cancel();
        timers.delete(id);
        // The winners are saved before the message, so a crash in between can't lead to a second draw.
        if (!giveaway.winners) {
            giveaway.winners = await draw(await client.guilds.fetch(giveaway.guildId), giveaway.entrants, giveaway.winnerCount);
            giveaway.endsAt = Math.min(giveaway.endsAt, Date.now());
            giveaways.set(id, giveaway);
        }
        await announce(client, giveaway, winnersText(giveaway));
        giveaway.announced = true;
        giveaways.set(id, giveaway);
        return giveaway;
    } finally {
        ending.delete(id);
    }
}

/** Draws other winners in place of the old ones. Returns null when nobody else can win. */
export async function rerollGiveaway(client: Client, giveaway: Giveaway): Promise<Giveaway | null> {
    const replaced = [...(giveaway.replaced ?? []), ...(giveaway.winners ?? [])];
    const others = giveaway.entrants.filter(entrant => !replaced.includes(entrant));
    const winners = await draw(await client.guilds.fetch(giveaway.guildId), others, giveaway.winnerCount);
    if (!winners.length) return null;
    const changed = { ...giveaway, winners, replaced, announced: true };
    giveaways.set(giveaway.id, changed);
    await announce(client, changed, `🔄 הגרלה מחדש! ${winnersText(changed)}`);
    return changed;
}

/** Plans every saved giveaway again, and forgets the old ones. One that ended while the bot was off is drawn now. */
export function resumeGiveaways(client: Client): void {
    for (const giveaway of giveaways.values()) {
        if (giveaway.endsAt < Date.now() - KEEP_MS) giveaways.delete(giveaway.id);
        else if (!giveaway.announced) plan(client, giveaway);
    }
}

export function stopGiveaways(): void {
    for (const timer of timers.values()) timer.cancel();
    timers.clear();
}

function plan(client: Client, giveaway: Giveaway): void {
    timers.set(giveaway.id, setLongTimeout(() => {
        endGiveaway(client, giveaway.id).catch(error => console.error('Could not end a giveaway:', error));
    }, giveaway.endsAt - Date.now()));
}

/** Picks members at random. Someone who left the server gives their place to the next one. */
async function draw(guild: Guild, entrants: string[], count: number): Promise<string[]> {
    const winners: string[] = [];
    const left = [...entrants];
    while (left.length && winners.length < count) {
        const [userId] = left.splice(randomInt(left.length), 1);
        if (await isMember(guild, userId)) winners.push(userId);
    }
    return winners;
}

async function isMember(guild: Guild, userId: string): Promise<boolean> {
    try {
        await guild.members.fetch(userId);
        return true;
    } catch (error) {
        if ((error as { code?: unknown }).code === UNKNOWN_MEMBER) return false;
        throw error;
    }
}

const mentions = (users: string[]) => users.map(user => `<@${user}>`).join(', ');

function winnersText(giveaway: Giveaway): string {
    return giveaway.winners?.length
        ? `🎉 מזל טוב ${mentions(giveaway.winners)}! זכיתם ב: **${giveaway.prize}**`
        : `😢 אין זוכים בהגרלה על **${giveaway.prize}**, כי אף אחד לא השתתף.`;
}

async function announce(client: Client, giveaway: Giveaway, content: string): Promise<void> {
    const channel = await client.channels.fetch(giveaway.channelId);
    if (!channel?.isSendable()) throw new Error(`Cannot write in channel ${giveaway.channelId}.`);
    // Someone may have deleted the giveaway message. The winners are still announced then.
    const message = await channel.messages.fetch(giveaway.id).catch(() => null);
    const { embeds, components } = giveawayMessage(giveaway);
    await message?.edit({ embeds, components }).catch(error => console.error('Could not update a giveaway:', error));
    await channel.send({ content, allowedMentions: { users: giveaway.winners ?? [] } });
}

/** The message that members see, with the button while the giveaway runs. */
export function giveawayMessage(giveaway: Omit<Giveaway, 'id'>): Required<Pick<MessageCreateOptions, 'embeds' | 'components'>> {
    const over = Boolean(giveaway.winners);
    const ends = Math.floor(giveaway.endsAt / 1000);
    const embed = new EmbedBuilder()
        .setColor(over ? 0x808080 : 0xFFD700)
        .setTitle(`🎁 ${giveaway.prize}`)
        .setDescription(over ? 'ההגרלה הסתיימה.' : 'לחצו על הכפתור כדי להשתתף. לחיצה נוספת מבטלת.')
        .addFields(
            { name: over ? 'הסתיימה' : 'מסתיימת', value: `<t:${ends}:R>`, inline: true },
            { name: 'משתתפים', value: String(giveaway.entrants.length), inline: true },
            { name: 'מארח', value: `<@${giveaway.hostId}>`, inline: true },
            over
                ? { name: 'זוכים', value: mentions(giveaway.winners!) || 'אין' }
                : { name: 'מספר זוכים', value: String(giveaway.winnerCount), inline: true }
        );
    if (giveaway.minLevel > 1) embed.addFields({ name: 'רמה נדרשת', value: String(giveaway.minLevel), inline: true });

    const button = new ButtonBuilder()
        .setCustomId(BUTTON_ID).setLabel('השתתפות').setEmoji('🎉').setStyle(ButtonStyle.Success);
    return {
        embeds: [embed],
        components: over ? [] : [new ActionRowBuilder<ButtonBuilder>().addComponents(button)]
    };
}

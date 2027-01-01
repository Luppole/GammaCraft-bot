import { ChannelType, EmbedBuilder, type Guild, type GuildMember, type User } from 'discord.js';
import { roles } from './config';
import { StatsChannelDAO } from './dao';

// Discord allows two channel renames in ten minutes.
const STATS_DELAY_MS = 5 * 60_000;
const pendingStats = new Map<string, NodeJS.Timeout>();

/** Updates the member counters a few minutes after a change, once for all changes in that time. */
export function queueStatsUpdate(guild: Guild): void {
    if (pendingStats.has(guild.id)) return;
    pendingStats.set(guild.id, setTimeout(() => {
        pendingStats.delete(guild.id);
        updateStats(guild).catch(error => console.error('Could not update the member counters:', error));
    }, STATS_DELAY_MS));
}

export function cancelStatsUpdates(): void {
    for (const timer of pendingStats.values()) clearTimeout(timer);
    pendingStats.clear();
}

async function updateStats(guild: Guild): Promise<void> {
    const config = await StatsChannelDAO.getStatsChannel(guild.id);
    if (!config) return;

    const members = await guild.members.fetch();
    const counters: [string, number][] = [
        [config.memberChannelName, guild.memberCount],
        [config.roleChannelName, members.filter(member => member.roles.cache.has(config.roleId)).size]
    ];
    for (const [label, count] of counters) {
        const name = `${label}: ${count}`;
        const channel = guild.channels.cache.find(
            other => 'parentId' in other && other.parentId === config.categoryId && other.name.startsWith(`${label}:`)
        );
        if (channel && channel.name !== name) await channel.setName(name);
    }
}

export function welcomeEmbed(guild: Guild, user: User): EmbedBuilder {
    return new EmbedBuilder()
        .setColor(0x00FF7F)
        .setTitle(`🎉 ברוכים הבאים ל-${guild.name}!`)
        .setDescription(`היי ${user}, שמחים שאתה כאן!`)
        .setThumbnail(user.displayAvatarURL({ size: 256 }))
        .addFields({
            name: '📊 מידע שרת',
            value: `**סה״כ חברים:** ${guild.memberCount.toLocaleString()}\n**אתה חבר מספר ${guild.memberCount}**`
        })
        .setFooter({ text: `ברוכים הבאים ל-${guild.name}`, iconURL: guild.iconURL() ?? undefined })
        .setTimestamp();
}

export async function welcome(member: GuildMember): Promise<void> {
    const { guild } = member;
    if (guild.roles.cache.has(roles.member)) {
        await member.roles.add(roles.member).catch(error => console.error('Could not add the member role:', error));
    }

    const text = guild.channels.cache.filter(channel => channel.type === ChannelType.GuildText);
    const channel = text.find(other => /welcome|general|chat/.test(other.name)) ?? text.first();
    await channel?.send({ content: `👋 ${member.user}`, embeds: [welcomeEmbed(guild, member.user)] });
}

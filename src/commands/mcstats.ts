import { EmbedBuilder, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { checkServer, loadHistory, recordCheck, summarize } from '../serverMonitor';

const DAY_MS = 86_400_000;

export const data = new SlashCommandBuilder()
    .setName('mcstats')
    .setDescription('הצג סטטיסטיקות שרת מיינקראפט והיסטוריית זמינות');

export async function execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();

    const now = await checkServer();
    recordCheck(now);
    const checks = loadHistory();
    const day = summarize(checks, now.timestamp - DAY_MS);
    const week = summarize(checks, now.timestamp - 7 * DAY_MS);
    const percent = (value: number | null) => value === null ? 'No data' : `${value.toFixed(1)}%`;

    await interaction.editReply({
        embeds: [new EmbedBuilder()
            .setColor(now.online ? 0x00FF00 : 0xFF0000)
            .setTitle('📈 Minecraft Server Statistics')
            .addFields(
                { name: 'Status', value: now.online ? `🟢 Online (${now.players}/${now.maxPlayers} players)` : '🔴 Offline' },
                { name: '⏱️ Uptime (24h)', value: percent(day.uptime), inline: true },
                { name: '⏱️ Uptime (7d)', value: percent(week.uptime), inline: true },
                { name: '👥 Average players (24h)', value: day.average.toFixed(1), inline: true },
                { name: '🏆 Peak players (24h)', value: String(day.peak), inline: true }
            )
            .setFooter({ text: `Based on ${week.checks} checks` })
            .setTimestamp()]
    });
}

import { ChannelType, PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { checkServer, statusChannels, statusName } from '../serverMonitor';

export const data = new SlashCommandBuilder()
    .setName('mcserver')
    .setDescription('צור או נהל ערוץ קולי שמציג מצב שרת המיינקראפט')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand =>
        subcommand.setName('create').setDescription('צור ערוץ קולי שמציג מצב שרת המיינקראפט')
    )
    .addSubcommand(subcommand =>
        subcommand.setName('stop').setDescription('הפסק מעקב והסר את ערוץ המצב')
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ flags: 64 });

    const guild = interaction.guild;
    if (!guild) return interaction.editReply('This command can only be used in a server.');
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply('Only administrators can use this command.');
    }

    const entry = statusChannels.get(guild.id);
    const existing = entry ? await guild.channels.fetch(entry.channelId).catch(() => null) : null;

    if (interaction.options.getSubcommand() === 'stop') {
        if (!entry) return interaction.editReply('❌ There is no status channel in this server.');
        if (existing) await existing.delete();
        statusChannels.delete(guild.id);
        return interaction.editReply('✅ Removed the status channel.');
    }

    if (existing) return interaction.editReply(`❌ The status channel is already here: <#${existing.id}>.`);

    const channel = await guild.channels.create({
        name: statusName(await checkServer()),
        type: ChannelType.GuildVoice,
        permissionOverwrites: [{ id: guild.roles.everyone, deny: ['Connect'], allow: ['ViewChannel'] }]
    });
    statusChannels.set(guild.id, { guildId: guild.id, channelId: channel.id });
    return interaction.editReply(`✅ Created <#${channel.id}>. It updates every 5 minutes.`);
}

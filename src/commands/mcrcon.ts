import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { blockedCommand, runRcon } from '../rcon';

export const data = new SlashCommandBuilder()
    .setName('mcrcon')
    .setDescription('Execute RCON commands on the Minecraft server (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
        option.setName('command')
            .setDescription('RCON command to execute')
            .setRequired(true)
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ flags: 64 });

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply('Only administrators can use RCON commands.');
    }

    const command = interaction.options.getString('command', true).trim().replace(/^\/+/, '');
    const blocked = blockedCommand(command);
    if (blocked) {
        return interaction.editReply(`❌ \`${blocked}\` can't be run from Discord. Use the server console.`);
    }

    try {
        const [answer] = await runRcon([command]);
        console.log(`[RCON] ${interaction.user.tag} ran: ${command}`);
        const output = answer.replace(/```/g, "'''").slice(0, 1800);
        await interaction.editReply(output.trim() ? `\`\`\`\n${output}\n\`\`\`` : '✅ Done. The server sent no output.');
    } catch (error) {
        console.error('RCON error:', error);
        await interaction.editReply('❌ Could not reach RCON. Check that it is enabled on the server and that RCON_PASSWORD is correct.');
    }
}

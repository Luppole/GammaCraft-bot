import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { welcomeEmbed } from '../members';

export const data = new SlashCommandBuilder()
    .setName('testwelcome')
    .setDescription('Test the welcome message system (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(option =>
        option.setName('user')
            .setDescription('User to simulate welcome for (optional)')
            .setRequired(false)
    );

export async function execute(interaction: any) {
    await interaction.deferReply({ flags: 64 });
    
    const guild = interaction.guild;
    if (!guild) {
        return interaction.editReply({ content: 'This command can only be used in a server.' });
    }

    try {
        const targetUser = interaction.options.getUser('user') || interaction.user;
        
        await interaction.editReply({ 
            content: `✅ **Welcome Message Preview** (This is what new members will see)\n👋 ${targetUser}`, 
            embeds: [welcomeEmbed(guild, targetUser)] 
        });

    } catch (error) {
        console.error('Error in testwelcome command:', error);
        await interaction.editReply({ content: 'Failed to generate welcome message preview.' });
    }
}

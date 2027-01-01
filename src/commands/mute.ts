import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { roles } from '../config';
import { formatDuration, parseDuration } from '../duration';
import { scheduleUnmute } from '../mutes';

export const data = new SlashCommandBuilder()
    .setName('mute')
    .setDescription('השתק משתמש על ידי מתן תפקיד מושתק')
    .addUserOption(option =>
        option.setName('user')
            .setDescription('משתמש להשתקה')
            .setRequired(true)
    )
    .addStringOption(option =>
        option.setName('duration')
            .setDescription('משך זמן (לדוגמה: 5m, 1h, 2d) - השאר ריק להשתקה קבועה')
            .setRequired(false)
    )
    .addStringOption(option =>
        option.setName('reason')
            .setDescription('סיבה להשתקה')
            .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

export async function execute(interaction: any) {
    await interaction.deferReply();

    const guild = interaction.guild;
    if (!guild) {
        return interaction.editReply({ content: 'This command can only be used in a server.' });
    }

    // Check if user has moderate members permissions
    if (!interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return interaction.editReply({ content: '❌ You don\'t have permission to mute members.' });
    }

    try {
        const targetUser = interaction.options.getUser('user');
        const durationStr = interaction.options.getString('duration');
        const reason = interaction.options.getString('reason') || 'No reason provided';

        if (!targetUser) {
            return interaction.editReply({ content: '❌ User not found.' });
        }

        // Check if target is the command user
        if (targetUser.id === interaction.user.id) {
            return interaction.editReply({ content: '❌ You cannot mute yourself.' });
        }

        // Check if target is the bot
        if (targetUser.id === interaction.client.user.id) {
            return interaction.editReply({ content: '❌ I cannot mute myself.' });
        }

        // Get member
        const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

        if (!targetMember) {
            return interaction.editReply({ content: '❌ User is not in this server.' });
        }

        // Check role hierarchy
        if (targetMember.roles.highest.position >= interaction.member.roles.highest.position) {
            return interaction.editReply({ content: '❌ You cannot mute someone with equal or higher roles.' });
        }

        // Get muted role
        const mutedRole = guild.roles.cache.get(roles.muted);
        if (!mutedRole) {
            return interaction.editReply({ content: '❌ Muted role not found. Please contact an administrator.' });
        }

        // Check if user is already muted
        if (targetMember.roles.cache.has(roles.muted)) {
            return interaction.editReply({ content: '❌ User is already muted.' });
        }

        // Parse duration
        let durationMs = 0;
        let durationText = 'permanent';
        
        if (durationStr) {
            durationMs = parseDuration(durationStr) ?? 0;
            if (durationMs === 0) {
                return interaction.editReply({ content: '❌ Invalid duration format. Use: 5m, 1h, 2d, etc.' });
            }
            if (durationMs > 30 * 24 * 60 * 60 * 1000) { // 30 days max
                return interaction.editReply({ content: '❌ Maximum mute duration is 30 days.' });
            }
            durationText = formatDuration(durationMs);
        }

        // Add muted role
        await targetMember.roles.add(mutedRole, `${reason} | Muted by ${interaction.user.tag}${durationMs ? ` for ${durationText}` : ''}`);

        if (durationMs > 0) {
            scheduleUnmute(interaction.client, {
                guildId: guild.id,
                userId: targetUser.id,
                until: Date.now() + durationMs
            });
        }

        await interaction.editReply({ 
            content: `✅ **${targetUser.tag}** has been muted${durationMs ? ` for ${durationText}` : ' permanently'}.\n**Reason:** ${reason}` 
        });

        console.log(`🔇 ${targetUser.tag} was muted by ${interaction.user.tag}${durationMs ? ` for ${durationText}` : ' permanently'} | Reason: ${reason}`);

    } catch (error) {
        console.error('Error in mute command:', error);
        await interaction.editReply({ content: '❌ Failed to mute the user. Please check my permissions and try again.' });
    }
}

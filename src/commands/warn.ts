import { PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { addWarning, clearWarnings, getWarnings } from '../warnings';

export const data = new SlashCommandBuilder()
    .setName('warn')
    .setDescription('הזהר משתמשים וצפה באזהרות שלהם')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(subcommand => subcommand
        .setName('add')
        .setDescription('הזהר משתמש')
        .addUserOption(option => option.setName('user').setDescription('המשתמש').setRequired(true))
        .addStringOption(option => option.setName('reason').setDescription('הסיבה').setRequired(true).setMaxLength(300)))
    .addSubcommand(subcommand => subcommand
        .setName('list')
        .setDescription('הצג את האזהרות של משתמש')
        .addUserOption(option => option.setName('user').setDescription('המשתמש').setRequired(true)))
    .addSubcommand(subcommand => subcommand
        .setName('clear')
        .setDescription('מחק את כל האזהרות של משתמש')
        .addUserOption(option => option.setName('user').setDescription('המשתמש').setRequired(true)));

export async function execute(interaction: ChatInputCommandInteraction) {
    const reply = (content: string) => interaction.reply({ content, flags: 64, allowedMentions: { parse: [] } });

    if (!interaction.inCachedGuild()) return reply('פקודה זו יכולה לשמש רק בשרת.');
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
        return reply('❌ אין לך הרשאה להזהיר משתמשים.');
    }

    const { guild } = interaction;
    const user = interaction.options.getUser('user', true);

    switch (interaction.options.getSubcommand()) {
        case 'add': {
            if (user.bot || user.id === interaction.user.id) return reply('❌ אי אפשר להזהיר את המשתמש הזה.');
            const member = await guild.members.fetch(user.id).catch(() => null);
            if (!member) return reply('❌ המשתמש לא נמצא בשרת.');
            const isOwner = guild.ownerId === interaction.user.id;
            if (!isOwner && member.roles.highest.position >= interaction.member.roles.highest.position) {
                return reply('❌ אי אפשר להזהיר משתמש עם תפקיד שווה או גבוה משלך.');
            }

            const reason = interaction.options.getString('reason', true);
            const count = addWarning(guild.id, user.id, { reason, moderatorId: interaction.user.id, at: Date.now() });
            // Members can block direct messages, and the warning still counts.
            const told = await user.send(`⚠️ קיבלת אזהרה בשרת ${guild.name}: ${reason}`).then(() => true, () => false);
            return reply(`⚠️ ${user} קיבל אזהרה (סה״כ ${count}): ${reason}${told ? '' : '\nלא הצלחתי לשלוח לו הודעה פרטית.'}`);
        }
        case 'clear':
            return reply(`✅ נמחקו ${clearWarnings(guild.id, user.id)} אזהרות של ${user}.`);
        default: {
            const all = getWarnings(guild.id, user.id);
            if (!all.length) return reply(`ל-${user} אין אזהרות.`);
            const lines = all.slice(-10).map(warning =>
                `• <t:${Math.floor(warning.at / 1000)}:d> ${warning.reason.slice(0, 120)} (<@${warning.moderatorId}>)`);
            return reply(`ל-${user} יש ${all.length} אזהרות:\n${lines.join('\n')}`);
        }
    }
}

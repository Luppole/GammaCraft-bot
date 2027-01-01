import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { parseDuration } from '../duration';
import { addReminder, cancelReminder, listReminders, MAX_REMINDERS } from '../reminders';

const YEAR_MS = 365 * 86_400_000;
const when = (at: number) => `<t:${Math.floor(at / 1000)}:R>`;

export const data = new SlashCommandBuilder()
    .setName('remind')
    .setDescription('צור ונהל תזכורות')
    .addSubcommand(subcommand => subcommand
        .setName('me')
        .setDescription('קבל תזכורת בערוץ הזה')
        .addStringOption(option => option.setName('in').setDescription('בעוד כמה זמן, לדוגמה: 30m, 2h, 1d12h').setRequired(true))
        .addStringOption(option => option.setName('text').setDescription('על מה להזכיר').setRequired(true).setMaxLength(500)))
    .addSubcommand(subcommand => subcommand.setName('list').setDescription('הצג את התזכורות שלך'))
    .addSubcommand(subcommand => subcommand
        .setName('cancel')
        .setDescription('בטל תזכורת')
        .addIntegerOption(option => option.setName('number').setDescription('מספר התזכורת ברשימה').setRequired(true).setMinValue(1)));

export async function execute(interaction: ChatInputCommandInteraction) {
    const reply = (content: string) => interaction.reply({ content, flags: 64, allowedMentions: { parse: [] } });
    const userId = interaction.user.id;

    switch (interaction.options.getSubcommand()) {
        case 'me': {
            const delay = parseDuration(interaction.options.getString('in', true));
            if (!delay || delay > YEAR_MS) return reply('❌ כתוב זמן כמו `30m`, `2h` או `1d12h`, עד שנה.');
            if (listReminders(userId).length >= MAX_REMINDERS) {
                return reply(`❌ יש לך כבר ${MAX_REMINDERS} תזכורות. בטל אחת עם \`/remind cancel\`.`);
            }
            const reminder = addReminder(interaction.client, {
                userId,
                channelId: interaction.channelId,
                text: interaction.options.getString('text', true),
                at: Date.now() + delay
            });
            return reply(`✅ אזכיר לך ${when(reminder.at)}: ${reminder.text}`);
        }
        case 'cancel': {
            const cancelled = cancelReminder(userId, interaction.options.getInteger('number', true));
            return reply(cancelled ? `✅ התזכורת בוטלה: ${cancelled.text}` : '❌ אין תזכורת עם המספר הזה. בדוק ב-`/remind list`.');
        }
        default: {
            const lines = listReminders(userId).map((reminder, index) => `${index + 1}. ${when(reminder.at)} ${reminder.text.slice(0, 150)}`);
            return reply(lines.length ? lines.join('\n') : 'אין לך תזכורות.');
        }
    }
}

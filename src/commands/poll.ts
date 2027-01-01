import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

const MAX_ANSWER_LENGTH = 55;

export const data = new SlashCommandBuilder()
    .setName('poll')
    .setDescription('צור סקר בערוץ')
    .addStringOption(option => option.setName('question').setDescription('השאלה').setRequired(true).setMaxLength(300))
    .addStringOption(option => option.setName('answers').setDescription('תשובות מופרדות בפסיקים, בין 2 ל-10').setRequired(true))
    .addIntegerOption(option => option.setName('hours').setDescription('כמה שעות הסקר פתוח (ברירת מחדל: 24)').setMinValue(1).setMaxValue(168))
    .addBooleanOption(option => option.setName('multiple').setDescription('אפשר לבחור כמה תשובות'));

/** Splits the answers, and drops empty and repeated ones. */
export function parseAnswers(text: string): string[] {
    return [...new Set(text.split(/[,\n]/).map(answer => answer.trim()).filter(Boolean))];
}

export async function execute(interaction: ChatInputCommandInteraction) {
    const answers = parseAnswers(interaction.options.getString('answers', true));
    if (answers.length < 2 || answers.length > 10) {
        return interaction.reply({ content: '❌ כתוב בין 2 ל-10 תשובות שונות, מופרדות בפסיקים.', flags: 64 });
    }
    if (answers.some(answer => answer.length > MAX_ANSWER_LENGTH)) {
        return interaction.reply({ content: `❌ תשובה יכולה להיות עד ${MAX_ANSWER_LENGTH} תווים.`, flags: 64 });
    }

    return interaction.reply({
        poll: {
            question: { text: interaction.options.getString('question', true) },
            answers: answers.map(text => ({ text })),
            duration: interaction.options.getInteger('hours') ?? 24,
            allowMultiselect: interaction.options.getBoolean('multiple') ?? false
        }
    });
}

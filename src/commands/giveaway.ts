import {
    PermissionFlagsBits, SlashCommandBuilder,
    type ButtonInteraction, type ChatInputCommandInteraction
} from 'discord.js';
import { UserLevelDAO } from '../dao';
import { parseDuration } from '../duration';
import {
    endGiveaway, finishedGiveaways, giveawayMessage, MAX_GIVEAWAYS, openGiveaway, rerollGiveaway,
    runningGiveaways, startGiveaway, toggleEntry, type Giveaway
} from '../giveaways';

const MIN_MS = 60_000;
const MAX_MS = 60 * 86_400_000;

export const data = new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('צור ונהל הגרלות')
    .addSubcommand(subcommand => subcommand
        .setName('start')
        .setDescription('התחל הגרלה בערוץ הזה')
        .addStringOption(option => option.setName('prize').setDescription('הפרס').setRequired(true).setMaxLength(200))
        .addStringOption(option => option.setName('in').setDescription('בעוד כמה זמן תסתיים, לדוגמה: 2h, 3d').setRequired(true))
        .addIntegerOption(option => option.setName('winners').setDescription('מספר הזוכים (ברירת מחדל: 1)').setMinValue(1).setMaxValue(20))
        .addIntegerOption(option => option.setName('level').setDescription('הרמה שצריך כדי להשתתף').setMinValue(1).setMaxValue(1000)))
    .addSubcommand(subcommand => subcommand.setName('list').setDescription('הצג את ההגרלות'))
    .addSubcommand(subcommand => subcommand
        .setName('end')
        .setDescription('סיים הגרלה עכשיו ובחר זוכים')
        .addIntegerOption(option => option.setName('number').setDescription('מספר ההגרלה ברשימה').setRequired(true).setMinValue(1)))
    .addSubcommand(subcommand => subcommand
        .setName('reroll')
        .setDescription('בחר זוכים אחרים בהגרלה שהסתיימה')
        .addIntegerOption(option => option.setName('number').setDescription('מספר ההגרלה ברשימה').setRequired(true).setMinValue(1)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

const line = (giveaway: Giveaway, index: number) =>
    `${index + 1}. **${giveaway.prize.slice(0, 80)}** <t:${Math.floor(giveaway.endsAt / 1000)}:R>, ${giveaway.entrants.length} משתתפים`;

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inCachedGuild() || !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '❌ רק מנהלים יכולים לנהל הגרלות.', flags: 64 });
    }
    await interaction.deferReply({ flags: 64 });
    const reply = (content: string) => interaction.editReply({ content, allowedMentions: { parse: [] } });
    const { client, guildId, options } = interaction;

    switch (options.getSubcommand()) {
        case 'start': {
            const length = parseDuration(options.getString('in', true));
            if (!length || length < MIN_MS || length > MAX_MS) {
                return reply('❌ כתוב זמן כמו `30m`, `2h` או `3d`, מדקה ועד 60 יום.');
            }
            if (runningGiveaways(guildId).length >= MAX_GIVEAWAYS) {
                return reply(`❌ יש כבר ${MAX_GIVEAWAYS} הגרלות פעילות.`);
            }
            if (!interaction.channel?.isSendable()) return reply('❌ אין לי אפשרות לכתוב בערוץ הזה.');
            await startGiveaway(client, interaction.channel, {
                guildId,
                hostId: interaction.user.id,
                prize: options.getString('prize', true),
                winnerCount: options.getInteger('winners') ?? 1,
                minLevel: options.getInteger('level') ?? 1,
                endsAt: Date.now() + length
            });
            return reply('✅ ההגרלה התחילה!');
        }
        case 'end': {
            const giveaway = runningGiveaways(guildId)[options.getInteger('number', true) - 1];
            if (!giveaway) return reply('❌ אין הגרלה פעילה עם המספר הזה. בדוק ב-`/giveaway list`.');
            await endGiveaway(client, giveaway.id);
            return reply('✅ ההגרלה הסתיימה.');
        }
        case 'reroll': {
            const giveaway = finishedGiveaways(guildId)[options.getInteger('number', true) - 1];
            if (!giveaway) return reply('❌ אין הגרלה שהסתיימה עם המספר הזה. בדוק ב-`/giveaway list`.');
            const changed = await rerollGiveaway(client, giveaway);
            return reply(changed ? '✅ נבחרו זוכים אחרים.' : '❌ אין עוד משתתפים שיכולים לזכות.');
        }
        default: {
            const running = runningGiveaways(guildId).map(line);
            const finished = finishedGiveaways(guildId).slice(0, 5).map(line);
            return reply([
                '**פעילות** (`/giveaway end`)', ...(running.length ? running : ['אין']),
                '**הסתיימו** (`/giveaway reroll`)', ...(finished.length ? finished : ['אין'])
            ].join('\n'));
        }
    }
}

/** A press on the button joins the giveaway, and the next press leaves it. */
export async function button(interaction: ButtonInteraction) {
    const tell = (content: string) => ({ content, flags: 64 } as const);
    const giveaway = openGiveaway(interaction.message.id);
    if (!giveaway) return interaction.reply(tell('❌ ההגרלה הזו כבר הסתיימה.'));

    const userId = interaction.user.id;
    const level = (await UserLevelDAO.getUserLevel(giveaway.guildId, userId))?.level ?? 1;
    if (level < giveaway.minLevel && !giveaway.entrants.includes(userId)) {
        return interaction.reply(tell(`❌ צריך רמה ${giveaway.minLevel} כדי להשתתף. הרמה שלך היא ${level}.`));
    }

    const result = toggleEntry(giveaway.id, userId);
    if (!result) return interaction.reply(tell('❌ ההגרלה הזו כבר הסתיימה.'));
    await interaction.update(giveawayMessage(result.giveaway));
    await interaction.followUp(tell(result.joined ? '✅ נכנסת להגרלה. בהצלחה!' : '👋 יצאת מההגרלה.'));
}

import './config';
import { Client, Events, GatewayIntentBits, type ButtonInteraction, type ChatInputCommandInteraction } from 'discord.js';
import { loadCommands } from './commandLoader';
import { handleDiscordMessage } from './commands/mcchat';
import { resumeGiveaways, stopGiveaways } from './giveaways';
import { cancelStatsUpdates, queueStatsUpdate, welcome } from './members';
import { resumeMutes } from './mutes';
import { registerCommands } from './registerCommands';
import { resumeReminders, stopReminders } from './reminders';
import { cancelAllSchedules, startAllSchedules } from './scheduler';
import { startMonitor } from './serverMonitor';
import { awardXp } from './xp';

const commands = loadCommands();
let stopMonitor = () => {};

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates
    ]
});

client.once(Events.ClientReady, async ready => {
    console.log(`מחובר בתור ${ready.user.tag}!`);
    try {
        await registerCommands(commands.values());
        await startAllSchedules(ready);
        resumeMutes(ready);
        resumeReminders(ready);
        resumeGiveaways(ready);
        stopMonitor = startMonitor(ready);
        console.log('🎉 הבוט מוכן!');
    } catch (error) {
        console.error('Startup did not finish:', error);
    }
});

client.on(Events.MessageCreate, async message => {
    if (message.author.bot || !message.inGuild()) return;
    await Promise.all([
        awardXp(message).catch(error => console.error('Could not award XP:', error)),
        handleDiscordMessage(message).catch(error => console.error('The chat bridge failed:', error))
    ]);
});

client.on(Events.GuildMemberAdd, member => {
    welcome(member).catch(error => console.error('Could not welcome a member:', error));
    queueStatsUpdate(member.guild);
});
client.on(Events.GuildMemberRemove, member => queueStatsUpdate(member.guild));
client.on(Events.GuildMemberUpdate, (_, member) => queueStatsUpdate(member.guild));

client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand() && !interaction.isButton()) return;
    const name = interaction.isButton() ? interaction.customId.split(':')[0] : interaction.commandName;
    const command = commands.get(name);
    if (!command) return;

    try {
        if (interaction.isButton()) await command.button?.(interaction);
        else await command.execute(interaction);
    } catch (error) {
        console.error(`Error executing command ${name}:`, error);
        await reportFailure(interaction).catch(failure => console.error('Could not report the error:', failure));
    }
});

async function reportFailure(interaction: ButtonInteraction | ChatInputCommandInteraction): Promise<void> {
    const content = 'There was an error executing this command!';
    if (interaction.deferred) await interaction.editReply(content);
    else if (!interaction.replied) await interaction.reply({ content, flags: 64 });
}

client.on(Events.Error, error => console.error('Discord connection error:', error));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, async () => {
        cancelAllSchedules();
        stopReminders();
        stopGiveaways();
        cancelStatsUpdates();
        stopMonitor();
        await client.destroy();
        process.exit(0);
    });
}

client.login(process.env.DISCORD_TOKEN).catch(error => {
    console.error('Failed to login:', error.message);
    process.exit(1);
});

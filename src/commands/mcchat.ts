import {
    ChannelType,
    PermissionFlagsBits,
    SlashCommandBuilder,
    type ChatInputCommandInteraction,
    type Message
} from 'discord.js';
import { JsonStore } from '../jsonStore';
import { runRcon, toMinecraftChat } from '../rcon';

/** The bridged channel of each server. It is saved, so the bridge comes back after a restart. */
const bridges = new JsonStore<{ channelId: string }>('chatBridges.json');

export const data = new SlashCommandBuilder()
    .setName('mcchat')
    .setDescription('Send this channel\'s messages to the Minecraft chat')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand => subcommand.setName('start').setDescription('Start the chat bridge in this channel'))
    .addSubcommand(subcommand => subcommand.setName('stop').setDescription('Stop the chat bridge'))
    .addSubcommand(subcommand => subcommand.setName('status').setDescription('Check the chat bridge'));

export async function execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ flags: 64 });

    if (!interaction.guildId) {
        return interaction.editReply('This command can only be used in a server.');
    }
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply('Only administrators can manage the chat bridge.');
    }

    const bridge = bridges.get(interaction.guildId);
    switch (interaction.options.getSubcommand()) {
        case 'start': {
            if (interaction.channel?.type !== ChannelType.GuildText) {
                return interaction.editReply('❌ Start the bridge in a text channel.');
            }
            if (!await canReachServer()) {
                return interaction.editReply('❌ Could not reach RCON. Check that it is enabled on the server and that RCON_PASSWORD is correct.');
            }
            bridges.set(interaction.guildId, { channelId: interaction.channel.id });
            return interaction.editReply(
                '✅ Messages in this channel now go to the Minecraft chat. ' +
                'To bring Minecraft chat to Discord, install a server plugin such as DiscordSRV.'
            );
        }
        case 'stop':
            return interaction.editReply(
                bridges.delete(interaction.guildId) ? '✅ The chat bridge is off.' : 'The chat bridge was not running.'
            );
        default:
            if (!bridge) return interaction.editReply('🔴 The chat bridge is off. Use `/mcchat start` in a channel.');
            return interaction.editReply(
                `🟢 The chat bridge runs in <#${bridge.channelId}>. RCON ${await canReachServer() ? 'answers' : 'does not answer'}.`
            );
    }
}

async function canReachServer(): Promise<boolean> {
    try {
        await runRcon(['list']);
        return true;
    } catch (error) {
        console.error('[CHAT BRIDGE] RCON check failed:', error);
        return false;
    }
}

export async function handleDiscordMessage(message: Message, send = runRcon): Promise<void> {
    if (message.author.bot || !message.guildId) return;
    if (bridges.get(message.guildId)?.channelId !== message.channelId) return;

    const files = message.attachments.size;
    const content = [message.content, files > 0 ? `[${files} file(s)]` : ''].join(' ').trim();
    if (!content) return;

    try {
        await send([toMinecraftChat(message.member?.displayName ?? message.author.username, content)]);
    } catch (error) {
        console.error('[CHAT BRIDGE] Could not send a message to Minecraft:', error);
    }
}

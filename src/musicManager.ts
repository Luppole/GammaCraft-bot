import {
    AudioPlayerStatus,
    createAudioPlayer,
    createAudioResource,
    entersState,
    joinVoiceChannel,
    VoiceConnectionStatus,
    type AudioPlayer,
    type AudioResource,
    type VoiceConnection
} from '@discordjs/voice';
import { Quality, Ytdl, parseVideoId } from '@distube/ytdl-core';
import { EmbedBuilder, type GuildMember, type TextChannel, type VoiceChannel } from 'discord.js';
import { SongQueue, type LoopMode } from './songQueue';

export interface Song {
    title: string;
    url: string;
    duration: string;
    thumbnail: string;
    requestedBy: GuildMember;
    channel: string;
}

const youtube = new Ytdl();

export function formatSongLength(seconds: number): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = Math.floor(seconds % 60);
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

function videoId(query: string): string | null {
    try {
        return /^https?:\/\//.test(query) ? parseVideoId(query) ?? null : null;
    } catch {
        return null;
    }
}

export class MusicManager {
    private static instances = new Map<string, MusicManager>();

    private readonly queue = new SongQueue<Song>();
    private readonly player: AudioPlayer = createAudioPlayer();
    private connection: VoiceConnection | null = null;
    private resource: AudioResource | null = null;
    private textChannel: TextChannel | null = null;
    private volume = 0.5;
    private busy = false;
    private endReason: 'finished' | 'skipped' | 'failed' = 'finished';

    private constructor(private readonly guildId: string) {
        // An error is always followed by Idle, so only Idle moves the queue on.
        this.player.on('error', error => {
            console.error('שגיאה בנגן המוזיקה:', error);
            this.endReason = 'failed';
            this.say('❌ שגיאה בניגון השיר. עובר לשיר הבא...');
        });
        this.player.on(AudioPlayerStatus.Idle, () => {
            const reason = this.endReason;
            this.endReason = 'finished';
            if (this.busy) void this.advance(reason);
        });
    }

    static getInstance(guildId: string): MusicManager {
        let manager = this.instances.get(guildId);
        if (!manager) {
            manager = new MusicManager(guildId);
            this.instances.set(guildId, manager);
        }
        return manager;
    }

    async join(voiceChannel: VoiceChannel, textChannel: TextChannel): Promise<boolean> {
        this.textChannel = textChannel;
        if (this.connection?.state.status === VoiceConnectionStatus.Ready) return true;

        this.closeConnection();
        const connection = joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId: voiceChannel.guild.id,
            adapterCreator: voiceChannel.guild.voiceAdapterCreator
        });
        this.connection = connection;
        connection.on('error', error => console.error('שגיאת חיבור:', error));
        connection.on(VoiceConnectionStatus.Disconnected, async () => {
            // Moving between channels also disconnects for a moment, so wait before giving up.
            try {
                await Promise.race([
                    entersState(connection, VoiceConnectionStatus.Signalling, 5000),
                    entersState(connection, VoiceConnectionStatus.Connecting, 5000)
                ]);
            } catch {
                if (this.connection === connection) this.disconnect();
            }
        });

        try {
            await entersState(connection, VoiceConnectionStatus.Ready, 10_000);
            connection.subscribe(this.player);
            return true;
        } catch (error) {
            console.error('שגיאה בהתחברות לערוץ קולי:', error);
            this.closeConnection();
            return false;
        }
    }

    async addSong(query: string, member: GuildMember): Promise<Song | null> {
        try {
            const id = videoId(query);
            const video = id
                ? (await youtube.getInfo(id)).videoDetails
                : (await youtube.search(query, { limit: 1 }))[0];
            if (!video) return null;

            const song: Song = {
                title: video.title,
                url: video.url,
                duration: video.isLive ? '🔴 LIVE' : formatSongLength(video.lengthSeconds ?? 0),
                thumbnail: video.thumbnails[0]?.url ?? '',
                requestedBy: member,
                channel: video.author.name ?? 'ערוץ לא ידוע'
            };
            this.queue.add(song);
            return song;
        } catch (error) {
            console.error('שגיאה בהוספת שיר:', error);
            return null;
        }
    }

    /** Starts the queue when nothing is playing. */
    async play(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        await this.advance('finished');
    }

    private async advance(reason: 'finished' | 'skipped' | 'failed'): Promise<void> {
        let song = this.queue.next(reason);
        while (song) {
            try {
                const info = await youtube.getInfo(song.url);
                // The queue may have been stopped or skipped while the video was loading.
                if (!this.busy || this.queue.current !== song) return;

                const stream = youtube.download(info, {
                    quality: Quality.HighestAudio,
                    filter: { hasAudio: true, hasVideo: false }
                });
                this.resource = createAudioResource(stream, { inlineVolume: true });
                this.resource.volume?.setVolume(this.volume);
                this.player.play(this.resource);
                this.announce(song);
                return;
            } catch (error) {
                console.error('שגיאה בניגון:', error);
                this.say(`❌ לא ניתן לנגן את "${song.title}". עובר לשיר הבא...`);
                song = this.queue.next('failed');
            }
        }

        if (!this.busy) return;
        this.busy = false;
        this.say({
            embeds: [new EmbedBuilder()
                .setColor(0xff9900)
                .setTitle('🎵 התור הסתיים')
                .setDescription('כל השירים הושמעו! השתמש ב `/play` כדי להוסיף עוד שירים.')]
        });
    }

    private announce(song: Song): void {
        this.say({
            embeds: [new EmbedBuilder()
                .setColor(0x00ff00)
                .setTitle('🎵 מתחיל לנגן')
                .setDescription(`**${song.title}**`)
                .setThumbnail(song.thumbnail || null)
                .addFields(
                    { name: '⏱️ משך', value: song.duration, inline: true },
                    { name: '👤 התבקש על ידי', value: song.requestedBy.displayName, inline: true },
                    { name: '📋 בתור', value: `${this.queue.length} שירים`, inline: true }
                )]
        });
    }

    private say(message: string | { embeds: EmbedBuilder[] }): void {
        this.textChannel?.send(message).catch(error => console.error('שגיאה בשליחת הודעה:', error));
    }

    skip(): boolean {
        if (this.player.state.status === AudioPlayerStatus.Idle) return false;
        this.endReason = 'skipped';
        return this.player.stop(true);
    }

    pause(): boolean {
        return this.player.pause();
    }

    resume(): boolean {
        return this.player.unpause();
    }

    stop(): void {
        this.busy = false;
        this.queue.clear();
        this.queue.current = null;
        this.player.stop(true);
        this.resource = null;
    }

    setVolume(volume: number): void {
        this.volume = Math.max(0, Math.min(1, volume));
        this.resource?.volume?.setVolume(this.volume);
    }

    setLoopMode(mode: LoopMode): void {
        this.queue.loop = mode;
    }

    shuffle(): void {
        this.queue.shuffle();
    }

    clearQueue(): void {
        this.queue.clear();
    }

    getQueue(): Song[] {
        return this.queue.list();
    }

    getCurrentSong(): Song | null {
        return this.queue.current;
    }

    getStatus() {
        return {
            isPlaying: this.busy && this.player.state.status !== AudioPlayerStatus.Paused,
            currentSong: this.queue.current,
            queueLength: this.queue.length,
            volume: this.volume,
            loopMode: this.queue.loop as string
        };
    }

    disconnect(): void {
        this.stop();
        this.closeConnection();
        this.textChannel = null;
        MusicManager.instances.delete(this.guildId);
    }

    private closeConnection(): void {
        const connection = this.connection;
        this.connection = null;
        if (connection && connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
    }
}

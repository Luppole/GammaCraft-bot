import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/** Gives each test file its own data folder. Import this before anything from src. */
export const dataDir = mkdtempSync(join(tmpdir(), 'gammacraft-'));
process.env.DATA_DIR = dataDir;

/** A stand-in for a slash command interaction that records the replies. */
export function fakeInteraction(subcommand: string, options: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
    const replies: any[] = [];
    const get = (name: string) => options[name] ?? null;
    return {
        replies,
        guildId: 'g',
        channelId: 'c',
        user: { id: 'u', tag: 'user' },
        client: {},
        memberPermissions: { has: () => true },
        inCachedGuild: () => true,
        options: {
            getSubcommand: () => subcommand,
            getString: get, getInteger: get, getUser: get, getBoolean: get
        },
        deferReply: async () => {},
        reply: async (message: any) => { replies.push(message); },
        editReply: async (message: any) => { replies.push(message); },
        ...extra
    } as any;
}

import { JsonStore } from './jsonStore';

export interface UserLevel {
    guildId: string;
    userId: string;
    xp: number;
    level: number;
    messages: number;
    lastMessage: number;
}

export interface ScheduledMessage {
    guildId: string;
    name: string;
    message: string;
    channelId: string;
    intervalHours: number;
    lastSent: number;
    active: boolean;
}

export interface StatsChannel {
    guildId: string;
    memberChannelName: string;
    roleChannelName: string;
    roleId: string;
    categoryId: string;
}

export interface LevelRole {
    guildId: string;
    level: number;
    roleId: string;
}

const userLevels = new JsonStore<UserLevel>('userLevels.json');
const scheduledMessages = new JsonStore<ScheduledMessage>('scheduledMessages.json');
const statsChannels = new JsonStore<StatsChannel>('statsChannels.json');
const levelRoles = new JsonStore<LevelRole>('levelRoles.json');

export const UserLevelDAO = {
    async getUserLevel(guildId: string, userId: string): Promise<UserLevel | null> {
        return userLevels.get(`${guildId}-${userId}`);
    },
    async saveUserLevel(userLevel: UserLevel): Promise<void> {
        userLevels.set(`${userLevel.guildId}-${userLevel.userId}`, userLevel);
    },
    async getGuildLeaderboard(guildId: string, limit = 10, offset = 0): Promise<UserLevel[]> {
        return userLevels.values()
            .filter(user => user.guildId === guildId)
            .sort((a, b) => b.xp - a.xp)
            .slice(offset, offset + limit);
    },
    async getGuildUserCount(guildId: string): Promise<number> {
        return userLevels.values().filter(user => user.guildId === guildId).length;
    }
};

export const ScheduledMessageDAO = {
    async getGuildScheduledMessages(guildId: string): Promise<ScheduledMessage[]> {
        return scheduledMessages.values().filter(message => message.guildId === guildId);
    },
    async saveScheduledMessage(message: ScheduledMessage): Promise<void> {
        scheduledMessages.set(`${message.guildId}-${message.name}`, message);
    },
    async updateLastSent(guildId: string, name: string, lastSent: number): Promise<void> {
        const message = scheduledMessages.get(`${guildId}-${name}`);
        if (message) scheduledMessages.set(`${guildId}-${name}`, { ...message, lastSent });
    },
    async deleteScheduledMessage(guildId: string, name: string): Promise<void> {
        scheduledMessages.delete(`${guildId}-${name}`);
    }
};

export const StatsChannelDAO = {
    async getStatsChannel(guildId: string): Promise<StatsChannel | null> {
        return statsChannels.get(guildId);
    },
    async saveStatsChannel(channel: StatsChannel): Promise<void> {
        statsChannels.set(channel.guildId, channel);
    }
};

export const LevelRoleDAO = {
    async getGuildLevelRoles(guildId: string): Promise<LevelRole[]> {
        return levelRoles.values()
            .filter(role => role.guildId === guildId)
            .sort((a, b) => a.level - b.level);
    },
    async saveLevelRole(role: LevelRole): Promise<void> {
        levelRoles.set(`${role.guildId}-${role.level}`, role);
    }
};

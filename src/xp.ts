import type { Message } from 'discord.js';
import { LevelRoleDAO, UserLevelDAO } from './dao';
import { levelForXp, randomXp, XP_COOLDOWN_MS } from './levels';

/** Gives XP for a message, announces a new level and adds the roles that come with it. */
export async function awardXp(message: Message<true>, now = Date.now(), gained = randomXp()): Promise<void> {
    const { guild, author } = message;
    const user = await UserLevelDAO.getUserLevel(guild.id, author.id)
        ?? { guildId: guild.id, userId: author.id, xp: 0, level: 1, messages: 0, lastMessage: 0 };

    user.messages += 1;
    const cooling = now - user.lastMessage < XP_COOLDOWN_MS;
    const before = user.level;
    if (!cooling) {
        user.xp += gained;
        user.lastMessage = now;
        user.level = levelForXp(user.xp);
    }
    await UserLevelDAO.saveUserLevel(user);
    if (user.level <= before) return;

    await message.channel.send(`🎉 מזל טוב ${author}! הגעת ל**רמה ${user.level}**! 🎉`);

    const member = message.member ?? await guild.members.fetch(author.id);
    for (const { level, roleId } of await LevelRoleDAO.getGuildLevelRoles(guild.id)) {
        const role = guild.roles.cache.get(roleId);
        if (level > user.level || !role || member.roles.cache.has(roleId)) continue;
        await member.roles.add(role);
        await message.channel.send(`🏆 ${author} קיבל את התפקיד **${role.name}** על הגעה לרמה ${level}!`);
    }
}

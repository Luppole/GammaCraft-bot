export const XP_COOLDOWN_MS = 30_000;
export const MIN_XP = 20;
export const MAX_XP = 35;

/** Total XP needed to reach a level. Everyone starts at level 1 with no XP. */
export function xpForLevel(level: number): number {
    return level <= 1 ? 0 : level * level * 100;
}

export function levelForXp(xp: number): number {
    return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 100)));
}

export function randomXp(random: () => number = Math.random): number {
    return MIN_XP + Math.floor(random() * (MAX_XP - MIN_XP + 1));
}

export interface LevelProgress {
    level: number;
    /** XP earned since the start of this level. */
    earned: number;
    /** XP between the start of this level and the next one. */
    needed: number;
    /** XP still missing for the next level. */
    remaining: number;
    percent: number;
}

export function levelProgress(xp: number): LevelProgress {
    const level = levelForXp(xp);
    const start = xpForLevel(level);
    const next = xpForLevel(level + 1);
    const earned = xp - start;
    const needed = next - start;
    return { level, earned, needed, remaining: next - xp, percent: (earned / needed) * 100 };
}

export function progressBar(percent: number, length = 20): string {
    const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * length);
    return '█'.repeat(filled) + '░'.repeat(length - filled);
}

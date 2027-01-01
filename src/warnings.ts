import { JsonStore } from './jsonStore';

export interface Warning {
    reason: string;
    moderatorId: string;
    at: number;
}

const warnings = new JsonStore<Warning[]>('warnings.json');
const keyOf = (guildId: string, userId: string) => `${guildId}-${userId}`;

export function getWarnings(guildId: string, userId: string): Warning[] {
    return warnings.get(keyOf(guildId, userId)) ?? [];
}

/** Saves a warning and returns how many the member has now. */
export function addWarning(guildId: string, userId: string, warning: Warning): number {
    const all = [...getWarnings(guildId, userId), warning];
    warnings.set(keyOf(guildId, userId), all);
    return all.length;
}

export function clearWarnings(guildId: string, userId: string): number {
    const count = getWarnings(guildId, userId).length;
    warnings.delete(keyOf(guildId, userId));
    return count;
}

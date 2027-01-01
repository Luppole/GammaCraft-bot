const UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** Reads durations such as "90m" or "1d12h". Returns null for anything else. */
export function parseDuration(text: string): number | null {
    const compact = text.replace(/\s+/g, '').toLowerCase();
    if (!/^(\d+[smhd])+$/.test(compact)) return null;

    let total = 0;
    for (const [, amount, unit] of compact.matchAll(/(\d+)([smhd])/g)) {
        total += Number(amount) * UNITS[unit as keyof typeof UNITS];
    }
    return total > 0 && Number.isSafeInteger(total) ? total : null;
}

/** Writes a duration in the same style, such as "1d 12h". */
export function formatDuration(ms: number): string {
    const parts: string[] = [];
    let rest = Math.max(0, Math.floor(ms / 1000) * 1000);
    for (const unit of ['d', 'h', 'm', 's'] as const) {
        const amount = Math.floor(rest / UNITS[unit]);
        rest -= amount * UNITS[unit];
        if (amount > 0) parts.push(`${amount}${unit}`);
    }
    return parts.slice(0, 2).join(' ') || '0s';
}

const MAX_TIMEOUT = 2 ** 31 - 1;

/** Like setTimeout, but also works past 24.8 days, where setTimeout would fire at once. */
export function setLongTimeout(run: () => void, ms: number): { cancel(): void } {
    let timer: NodeJS.Timeout;
    const wait = (left: number) => {
        timer = left > MAX_TIMEOUT
            ? setTimeout(() => wait(left - MAX_TIMEOUT), MAX_TIMEOUT)
            : setTimeout(run, Math.max(0, left));
    };
    wait(ms);
    return { cancel: () => clearTimeout(timer) };
}

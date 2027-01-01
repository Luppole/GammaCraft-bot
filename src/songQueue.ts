export type LoopMode = 'off' | 'song' | 'queue';

/** Decides what plays next. It knows nothing about Discord or audio. */
export class SongQueue<T> {
    current: T | null = null;
    loop: LoopMode = 'off';
    private waiting: T[] = [];

    get length(): number {
        return this.waiting.length;
    }

    add(song: T): void {
        this.waiting.push(song);
    }

    list(): T[] {
        return [...this.waiting];
    }

    /** Moves on. A skip or a failed song leaves song repeat, or the same song would come straight back. */
    next(reason: 'finished' | 'skipped' | 'failed'): T | null {
        if (this.current && reason === 'finished' && this.loop === 'song') return this.current;
        if (this.current && reason !== 'failed' && this.loop === 'queue') this.waiting.push(this.current);
        this.current = this.waiting.shift() ?? null;
        return this.current;
    }

    shuffle(random: () => number = Math.random): void {
        for (let i = this.waiting.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [this.waiting[i], this.waiting[j]] = [this.waiting[j], this.waiting[i]];
        }
    }

    clear(): void {
        this.waiting = [];
    }
}

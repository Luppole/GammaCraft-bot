import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';

const dataDir = () => process.env.DATA_DIR || join(__dirname, '..', 'data');

/** A JSON file in the data folder that holds records by key. */
export class JsonStore<T> {
    constructor(private readonly fileName: string) {}

    /** Throws on a damaged file, so that the next write cannot replace everyone's data with nothing. */
    read(): Record<string, T> {
        const path = join(dataDir(), this.fileName);
        if (!existsSync(path)) return {};
        try {
            return JSON.parse(readFileSync(path, 'utf8'));
        } catch (error) {
            throw new Error(`${path} is not valid JSON. Fix it or restore a backup.`, { cause: error });
        }
    }

    get(key: string): T | null {
        return this.read()[key] ?? null;
    }

    values(): T[] {
        return Object.values(this.read());
    }

    set(key: string, value: T): void {
        const records = this.read();
        records[key] = value;
        this.write(records);
    }

    delete(key: string): boolean {
        const records = this.read();
        if (!(key in records)) return false;
        delete records[key];
        this.write(records);
        return true;
    }

    private write(records: Record<string, T>): void {
        mkdirSync(dataDir(), { recursive: true });
        const path = join(dataDir(), this.fileName);
        // Rename is atomic, so a crash leaves either the old file or the new one.
        writeFileSync(`${path}.tmp`, JSON.stringify(records, null, 2));
        renameSync(`${path}.tmp`, path);
    }
}

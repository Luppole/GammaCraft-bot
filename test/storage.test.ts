import { dataDir } from './helpers';
import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import { formatDuration, parseDuration, setLongTimeout } from '../src/duration';
import { JsonStore } from '../src/jsonStore';
import { nextDelay } from '../src/scheduler';
import { recordCheck, loadHistory, statusName, summarize } from '../src/serverMonitor';

const HOUR = 3_600_000;

test('a store saves, replaces and deletes', () => {
    const store = new JsonStore<number>('numbers.json');
    store.set('a', 1);
    store.set('a', 2);
    assert.equal(new JsonStore<number>('numbers.json').get('a'), 2);
    assert.equal(store.delete('a'), true);
    assert.equal(store.delete('a'), false);
    assert.ok(!readdirSync(dataDir).some(file => file.endsWith('.tmp')));
});

test('a damaged file is not overwritten', () => {
    writeFileSync(join(dataDir, 'bad.json'), '{ nope');
    const store = new JsonStore<number>('bad.json');
    assert.throws(() => store.set('a', 1), /not valid JSON/);
});

test('durations read and write the same style', () => {
    assert.equal(parseDuration('90m'), 90 * 60_000);
    assert.equal(parseDuration('1d 12h'), 36 * HOUR);
    for (const bad of ['', '5', 'm', '5x', '0m', '-5m', '5m!']) assert.equal(parseDuration(bad), null);
    assert.equal(formatDuration(90 * 60_000), '1h 30m');
    assert.equal(formatDuration(0), '0s');
});

test('a wait past 24.8 days does not fire at once', async () => {
    let fired = false;
    const timer = setLongTimeout(() => { fired = true; }, 30 * 24 * HOUR);
    await new Promise(resolve => setTimeout(resolve, 20));
    timer.cancel();
    assert.equal(fired, false);
});

test('a schedule goes on from its last send after a restart', () => {
    const now = 100 * HOUR;
    assert.equal(nextDelay({ lastSent: now - 20 * HOUR, intervalHours: 24 }, now), 4 * HOUR);
    assert.equal(nextDelay({ lastSent: 0, intervalHours: 24 }, now), 60_000);
});

test('server history gives uptime and drops checks older than a week', () => {
    const now = Date.now();
    recordCheck({ timestamp: now - 8 * 24 * HOUR, online: true, players: 9, maxPlayers: 20 });
    recordCheck({ timestamp: now - HOUR, online: true, players: 4, maxPlayers: 20 });
    recordCheck({ timestamp: now, online: false });
    assert.equal(loadHistory().length, 2);
    assert.deepEqual(summarize(loadHistory(), now - 24 * HOUR), { checks: 2, uptime: 50, average: 4, peak: 4 });
    assert.equal(summarize([], 0).uptime, null);
    assert.equal(statusName({ timestamp: now, online: true, players: 3, maxPlayers: 20 }), '🟢 למעלה (3/20)');
});

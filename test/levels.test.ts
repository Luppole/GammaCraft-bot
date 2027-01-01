import './helpers';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UserLevelDAO } from '../src/dao';
import { levelForXp, levelProgress, progressBar, randomXp, xpForLevel } from '../src/levels';
import { awardXp } from '../src/xp';

test('a level starts exactly at its XP', () => {
    for (let level = 2; level < 200; level++) {
        assert.equal(levelForXp(xpForLevel(level)), level);
        assert.equal(levelForXp(xpForLevel(level) - 1), level - 1);
    }
});

test('a new member has progress from zero, not below it', () => {
    assert.deepEqual(levelProgress(0), { level: 1, earned: 0, needed: 400, remaining: 400, percent: 0 });
    assert.equal(levelProgress(200).percent, 50);
});

test('XP per message is from 20 to 35', () => {
    assert.equal(randomXp(() => 0), 20);
    assert.equal(randomXp(() => 0.9999), 35);
});

test('the progress bar keeps its length', () => {
    assert.equal(progressBar(-5, 10), '░'.repeat(10));
    assert.equal(progressBar(50, 10), '█████░░░░░');
    assert.equal(progressBar(150, 10), '█'.repeat(10));
});

test('messages count during the cooldown, but give no XP', async () => {
    const sent: string[] = [];
    const message = {
        author: { id: 'u' },
        member: { roles: { cache: new Map() } },
        guild: { id: 'g', roles: { cache: new Map() } },
        channel: { send: async (text: string) => { sent.push(text); } }
    } as any;
    await awardXp(message, 1_000_000, 30);
    await awardXp(message, 1_010_000, 30);
    await awardXp(message, 1_040_000, 900);

    const user = await UserLevelDAO.getUserLevel('g', 'u');
    assert.equal(user?.xp, 930);
    assert.equal(user?.messages, 3);
    assert.equal(user?.level, 3);
    assert.equal(sent.length, 1);
});

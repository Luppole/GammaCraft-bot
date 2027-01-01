import { fakeInteraction } from './helpers';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCommands } from '../src/commandLoader';
import * as poll from '../src/commands/poll';
import * as remind from '../src/commands/remind';
import * as warn from '../src/commands/warn';
import { listReminders, stopReminders } from '../src/reminders';

test('every command loads and is valid for Discord', () => {
    const commands = loadCommands();
    assert.ok(commands.size > 30);
    for (const command of commands.values()) assert.ok(command.data.toJSON().description);
});

test('reminders can be added, listed and cancelled', async () => {
    const added = fakeInteraction('me', { in: '2h', text: 'feed the wolves' });
    await remind.execute(added);
    assert.match(added.replies[0].content, /feed the wolves/);

    const listed = fakeInteraction('list');
    await remind.execute(listed);
    assert.match(listed.replies[0].content, /^1\. .*feed the wolves/);

    await remind.execute(fakeInteraction('cancel', { number: 1 }));
    assert.equal(listReminders('u').length, 0);
    stopReminders();
});

test('a reminder needs a real duration', async () => {
    const interaction = fakeInteraction('me', { in: 'soon', text: 'x' });
    await remind.execute(interaction);
    assert.match(interaction.replies[0].content, /^❌/);
    assert.equal(listReminders('u').length, 0);
});

test('a poll drops empty and repeated answers', async () => {
    assert.deepEqual(poll.parseAnswers('כן, לא, כן, ,אולי'), ['כן', 'לא', 'אולי']);

    const good = fakeInteraction('', { question: 'Event?', answers: 'yes,no' });
    await poll.execute(good);
    assert.equal(good.replies[0].poll.answers.length, 2);
    assert.equal(good.replies[0].poll.duration, 24);

    const bad = fakeInteraction('', { question: 'Event?', answers: 'yes' });
    await poll.execute(bad);
    assert.match(bad.replies[0].content, /^❌/);
});

test('warnings add up, and respect the role order', async () => {
    const target = { id: 't', bot: false, send: async () => { throw new Error('blocked'); } };
    const setup = (moderator: number, member: number) => ({
        member: { roles: { highest: { position: moderator } } },
        guild: {
            id: 'g', name: 'Gamma', ownerId: 'owner',
            members: { fetch: async () => ({ roles: { highest: { position: member } } }) }
        }
    });

    const low = fakeInteraction('add', { user: target, reason: 'spam' }, setup(1, 5));
    await warn.execute(low);
    assert.match(low.replies[0].content, /^❌/);

    await warn.execute(fakeInteraction('add', { user: target, reason: 'spam' }, setup(5, 1)));
    const second = fakeInteraction('add', { user: target, reason: 'again' }, setup(5, 1));
    await warn.execute(second);
    assert.match(second.replies[0].content, /סה״כ 2/);

    const cleared = fakeInteraction('clear', { user: target }, setup(5, 1));
    await warn.execute(cleared);
    assert.match(cleared.replies[0].content, /2/);
});

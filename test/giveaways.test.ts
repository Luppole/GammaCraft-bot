import { fakeInteraction } from './helpers';
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import * as giveaway from '../src/commands/giveaway';
import { UserLevelDAO } from '../src/dao';
import {
    endGiveaway, finishedGiveaways, resumeGiveaways, runningGiveaways, startGiveaway, stopGiveaways, toggleEntry
} from '../src/giveaways';

let guildNumber = 0;
let guildId = '';
let messageNumber = 0;
beforeEach(() => { guildId = `guild${++guildNumber}`; });
after(stopGiveaways);

/** A server with one channel. Members in `gone` have left it. */
function fakeServer(gone: string[] = []) {
    const sent: any[] = [];
    const edits: any[] = [];
    const channel: any = {
        id: 'c',
        down: false,
        isSendable: () => true,
        send: async (message: any) => {
            if (channel.down) throw new Error('no connection');
            sent.push(message);
            return { id: `m${++messageNumber}` };
        },
        messages: { fetch: async () => ({ edit: async (message: any) => { edits.push(message); } }) }
    };
    const fetchMember = async (id: string) => {
        if (gone.includes(id)) throw Object.assign(new Error('Unknown Member'), { code: 10007 });
        return { id };
    };
    const client: any = {
        channels: { fetch: async () => channel },
        guilds: { fetch: async () => ({ members: { fetch: fetchMember } }) }
    };
    return { channel, client, sent, edits };
}

async function start(server: ReturnType<typeof fakeServer>, entrants: string[], more = {}) {
    const created = await startGiveaway(server.client, server.channel, {
        guildId, hostId: 'host', prize: 'Elytra', winnerCount: 1, minLevel: 1, endsAt: Date.now() + 60_000, ...more
    });
    for (const entrant of entrants) toggleEntry(created.id, entrant);
    return created.id;
}

const command = (server: ReturnType<typeof fakeServer>, name: string, options = {}) =>
    fakeInteraction(name, options, { client: server.client, channel: server.channel, guildId });

function press(messageId: string, userId: string) {
    const answers: any[] = [];
    const updates: any[] = [];
    return {
        answers, updates,
        message: { id: messageId },
        user: { id: userId },
        reply: async (message: any) => { answers.push(message); },
        followUp: async (message: any) => { answers.push(message); },
        update: async (message: any) => { updates.push(message); }
    } as any;
}

test('a giveaway starts with a button, and a second press leaves it', async () => {
    const server = fakeServer();
    const interaction = command(server, 'start', { prize: 'Elytra', in: '2h', winners: 2 });
    await giveaway.execute(interaction);
    assert.match(interaction.replies[0].content, /^✅/);
    assert.equal(server.sent[0].components[0].toJSON().components[0].custom_id, 'giveaway:join');

    const { id } = runningGiveaways(guildId)[0];
    const join = press(id, 'dana');
    await giveaway.button(join);
    assert.match(join.answers[0].content, /^✅/);
    assert.equal(join.updates[0].embeds[0].toJSON().fields[1].value, '1');
    assert.deepEqual(runningGiveaways(guildId)[0].entrants, ['dana']);
    await giveaway.button(press(id, 'dana'));
    assert.deepEqual(runningGiveaways(guildId)[0].entrants, []);
});

test('a giveaway needs a time between a minute and 60 days', async () => {
    const server = fakeServer();
    for (const time of ['soon', '30s', '61d']) {
        const interaction = command(server, 'start', { prize: 'Elytra', in: time });
        await giveaway.execute(interaction);
        assert.match(interaction.replies[0].content, /^❌/);
    }
    assert.equal(server.sent.length, 0);
});

test('only managers can run giveaways', async () => {
    const interaction = fakeInteraction('list', {}, { memberPermissions: { has: () => false } });
    await giveaway.execute(interaction);
    assert.match(interaction.replies[0].content, /^❌/);
});

test('a level can be needed to join', async () => {
    const id = await start(fakeServer(), [], { minLevel: 5 });
    const low = press(id, 'new');
    await giveaway.button(low);
    assert.match(low.answers[0].content, /^❌/);

    await UserLevelDAO.saveUserLevel({ guildId, userId: 'old', xp: 2500, level: 5, messages: 1, lastMessage: 0 });
    await giveaway.button(press(id, 'old'));
    assert.deepEqual(runningGiveaways(guildId)[0].entrants, ['old']);
});

test('the draw picks different members who are still in the server', async () => {
    const server = fakeServer(['gone']);
    const id = await start(server, ['gone', 'a', 'b'], { winnerCount: 3 });
    await endGiveaway(server.client, id);
    const [finished] = finishedGiveaways(guildId);
    assert.deepEqual([...finished.winners!].sort(), ['a', 'b']);
    assert.deepEqual(server.sent[1].allowedMentions.users, finished.winners);
    assert.deepEqual(server.edits[0].components, []);

    const late = press(id, 'late');
    await giveaway.button(late);
    assert.match(late.answers[0].content, /^❌/);
});

test('two draws at the same time announce once', async () => {
    const server = fakeServer();
    const id = await start(server, ['a', 'b', 'c']);
    await Promise.all([endGiveaway(server.client, id), endGiveaway(server.client, id)]);
    await endGiveaway(server.client, id);
    assert.equal(server.sent.length, 2);
});

test('a giveaway without members ends without winners', async () => {
    const server = fakeServer();
    await start(server, []);
    await giveaway.execute(command(server, 'end', { number: 1 }));
    assert.deepEqual(finishedGiveaways(guildId)[0].winners, []);
    assert.match(server.sent[1].content, /אין זוכים/);
});

test('a reroll never brings back an old winner', async () => {
    const server = fakeServer();
    const id = await start(server, ['a', 'b', 'c']);
    await endGiveaway(server.client, id);
    const won = [finishedGiveaways(guildId)[0].winners![0]];
    for (let i = 0; i < 2; i++) {
        await giveaway.execute(command(server, 'reroll', { number: 1 }));
        won.push(finishedGiveaways(guildId)[0].winners![0]);
    }
    assert.deepEqual(won.sort(), ['a', 'b', 'c']);

    assert.equal(finishedGiveaways(guildId)[0].entrants.length, 3);
    const last = command(server, 'reroll', { number: 1 });
    await giveaway.execute(last);
    assert.match(last.replies[0].content, /^❌/);
});

test('winners that could not be announced are the same after a restart', async () => {
    const server = fakeServer();
    const id = await start(server, ['a', 'b', 'c', 'd', 'e', 'f']);
    server.channel.down = true;
    await assert.rejects(endGiveaway(server.client, id));
    const { winners } = finishedGiveaways(guildId)[0];

    server.channel.down = false;
    stopGiveaways();
    resumeGiveaways(server.client);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(finishedGiveaways(guildId)[0].winners, winners);
    assert.deepEqual(server.sent[1].allowedMentions.users, winners);
});

test('the list shows both kinds', async () => {
    const server = fakeServer();
    await endGiveaway(server.client, await start(server, ['a'], { prize: 'Trident' }));
    await start(server, [], { prize: 'Beacon' });
    const interaction = command(server, 'list');
    await giveaway.execute(interaction);
    assert.match(interaction.replies[0].content, /Beacon[^]*Trident/);
});

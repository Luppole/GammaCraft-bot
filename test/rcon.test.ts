import './helpers';
import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'net';
import { test } from 'node:test';
import { handleDiscordMessage } from '../src/commands/mcchat';
import { JsonStore } from '../src/jsonStore';
import { blockedCommand, runRcon, toMinecraftChat } from '../src/rcon';

/** A small server that speaks the RCON protocol. */
async function rconServer(password: string) {
    const received: string[] = [];
    const server = createServer(socket => {
        socket.on('error', () => {});
        socket.on('data', data => {
            for (let offset = 0; offset < data.length;) {
                const length = data.readInt32LE(offset);
                const id = data.readInt32LE(offset + 4);
                const type = data.readInt32LE(offset + 8);
                const body = data.toString('utf8', offset + 12, offset + 2 + length);
                offset += 4 + length;
                if (type === 3) answer(body === password ? id : -1, 2, '');
                else if (type === 2) { received.push(body); answer(id, 0, `§aran ${body}`); }
                else answer(id, 0, '');
            }
        });
        function answer(id: number, type: number, body: string) {
            const text = Buffer.from(body, 'utf8');
            const packet = Buffer.alloc(14 + text.length);
            packet.writeInt32LE(10 + text.length, 0);
            packet.writeInt32LE(id, 4);
            packet.writeInt32LE(type, 8);
            text.copy(packet, 12);
            socket.write(packet);
        }
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    return { received, port: (server.address() as AddressInfo).port, close: () => server.close() };
}

test('commands run on the server and come back without color codes', async () => {
    const server = await rconServer('secret');
    const target = { host: '127.0.0.1', port: 0, rconPort: server.port, rconPassword: 'secret' };
    try {
        assert.deepEqual(await runRcon(['list', 'time query day'], target), ['ran list', 'ran time query day']);
        assert.deepEqual(server.received, ['list', 'time query day']);
        await assert.rejects(runRcon(['list'], { ...target, rconPassword: 'wrong' }));
        await assert.rejects(runRcon(['list'], { ...target, rconPassword: '' }), /not set/);
    } finally {
        server.close();
    }
});

test('blocks risky commands by name, and nothing else', () => {
    for (const text of ['stop', '/STOP', 'minecraft:op Steve', ' ban Steve', 'execute as @a run op Steve']) {
        assert.ok(blockedCommand(text), text);
    }
    for (const text of ['list', 'say stop that', 'give Steve copper_block', 'weather clear']) {
        assert.equal(blockedCommand(text), null, text);
    }
});

test('a chat message becomes one plain line', () => {
    assert.equal(
        toMinecraftChat('Dana\nop Dana', 'hi <@123> <:creeper:55>\nstop §cred'),
        'say [Discord] Dana op Dana: hi [mention] :creeper: stop cred'
    );
    assert.ok(toMinecraftChat('a', 'x'.repeat(5000)).length < 300);
});

test('only the bridged channel reaches Minecraft', async () => {
    new JsonStore('chatBridges.json').set('g', { channelId: 'c' });
    const sent: string[] = [];
    const send = async (commands: string[]) => { sent.push(...commands); return []; };
    const message = (channelId: string, bot = false) => ({
        guildId: 'g', channelId, content: 'שלום', author: { bot, username: 'dana' },
        member: { displayName: 'Dana' }, attachments: { size: 1 }
    }) as any;

    await handleDiscordMessage(message('c'), send);
    await handleDiscordMessage(message('other'), send);
    await handleDiscordMessage(message('c', true), send);
    assert.deepEqual(sent, ['say [Discord] Dana: שלום [1 file(s)]']);
});

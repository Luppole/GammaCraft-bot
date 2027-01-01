import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatSongLength } from '../src/musicManager';
import { SongQueue } from '../src/songQueue';

function queueOf(...songs: string[]) {
    const queue = new SongQueue<string>();
    songs.forEach(song => queue.add(song));
    queue.next('finished');
    return queue;
}

test('plays in order and then ends', () => {
    const queue = queueOf('a', 'b');
    assert.equal(queue.current, 'a');
    assert.equal(queue.next('finished'), 'b');
    assert.equal(queue.next('finished'), null);
});

test('song repeat plays again, but a skip or an error moves on', () => {
    const queue = queueOf('a', 'b', 'c');
    queue.loop = 'song';
    assert.equal(queue.next('finished'), 'a');
    assert.equal(queue.next('skipped'), 'b');
    assert.equal(queue.next('failed'), 'c');
});

test('queue repeat goes round and drops a song that fails', () => {
    const queue = queueOf('a', 'b');
    queue.loop = 'queue';
    assert.equal(queue.next('finished'), 'b');
    assert.equal(queue.next('finished'), 'a');
    assert.equal(queue.next('failed'), 'b');
    assert.equal(queue.next('finished'), 'b');
});

test('shuffle keeps every song', () => {
    const queue = queueOf('now', 'a', 'b', 'c', 'd');
    queue.shuffle();
    assert.deepEqual(queue.list().sort(), ['a', 'b', 'c', 'd']);
});

test('song lengths', () => {
    assert.equal(formatSongLength(65), '1:05');
    assert.equal(formatSongLength(3661), '1:01:01');
});

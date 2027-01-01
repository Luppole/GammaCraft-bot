import './helpers';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCommands } from '../src/commandLoader';

test('every command loads and is valid for Discord', () => {
    const commands = loadCommands();
    assert.ok(commands.size > 30);
    for (const command of commands.values()) assert.ok(command.data.toJSON().description);
});

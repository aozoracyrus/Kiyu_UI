import { describe, expect, it } from 'vitest';
import { parsePrefix, PrefixOptions, resolveOptions, tokenize } from '../../src/core/prefix.js';
import type { Message } from 'discord.js';

const fakeMessage = {} as Message<true>;

describe('tokenize', () => {
  it('splits on whitespace and keeps quoted phrases', () => {
    expect(tokenize('slots 100')).toEqual(['slots', '100']);
    expect(tokenize('say "xin chào cả nhà"')).toEqual(['say', 'xin chào cả nhà']);
    expect(tokenize("say 'a  b'")).toEqual(['say', 'a  b']);
  });
});

describe('parsePrefix', () => {
  it('matches only the configured prefix without a space', () => {
    expect(parsePrefix('k balance', 'k')).toEqual({ name: 'balance', args: [] });
    expect(parsePrefix('kbalance @me 5', 'k')).toEqual({ name: 'balance', args: ['@me', '5'] });
    expect(parsePrefix('k balance', 'k!')).toBeNull();
    expect(parsePrefix('!balance', 'k')).toBeNull();
    expect(parsePrefix('hello', 'k')).toBeNull();
    expect(parsePrefix('k', 'k')).toBeNull();
  });

  it('lowercases the command name', () => {
    expect(parsePrefix('k SLOTS 10', 'k')?.name).toBe('slots');
  });
});

describe('resolveOptions', () => {
  const options = [
    { name: 'bet', type: 3, required: true },
    { name: 'times', type: 4 },
    { name: 'shout', type: 5 },
  ];

  it('maps positional tokens to declared options', async () => {
    const parsed = await resolveOptions(options, ['100', '3', 'yes'], fakeMessage);
    expect(parsed.getString('bet')).toBe('100');
    expect(parsed.getInteger('times')).toBe(3);
    expect(parsed.getBoolean('shout')).toBe(true);
  });

  it('throws a locale error when a required option is missing', async () => {
    await expect(resolveOptions(options, [], fakeMessage)).rejects.toMatchObject({
      localeKey: 'prefix.error.missingOption',
    });
  });

  it('throws when a number option is not numeric', async () => {
    await expect(resolveOptions(options, ['abc', 'x'], fakeMessage)).rejects.toMatchObject({
      localeKey: 'prefix.error.notNumber',
    });
  });

  it('reads subcommands before their options', async () => {
    const sub = [
      {
        name: 'add',
        type: 1,
        options: [{ name: 'amount', type: 4, required: true }],
      },
      { name: 'reset', type: 1 },
    ];
    const parsed = await resolveOptions(sub, ['add', '25'], fakeMessage);
    expect(parsed.getSubcommand()).toBe('add');
    expect(parsed.getInteger('amount')).toBe(25);
  });

  it('rejects unknown subcommands', async () => {
    await expect(
      resolveOptions([{ name: 'add', type: 1 }], ['nope'], fakeMessage),
    ).rejects.toMatchObject({ localeKey: 'prefix.error.missingSubcommand' });
  });

  it('returns null for optional options that were not supplied', () => {
    const empty = new PrefixOptions();
    expect(empty.getString('missing')).toBeNull();
    expect(empty.getInteger('missing')).toBeNull();
    expect(empty.getBoolean('missing')).toBeNull();
  });
});

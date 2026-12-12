import { describe, expect, it } from 'vitest';
import setprefix from '../../src/commands/config/setprefix.js';
import stick from '../../src/commands/utility/stick.js';
import say from '../../src/commands/utility/say.js';

type Json = {
  name: string;
  default_member_permissions?: string;
  options?: { name: string; required?: boolean }[];
};

const json = (command: { data: { toJSON(): unknown } }): Json => command.data.toJSON() as Json;

describe('say / stick / setprefix', () => {
  it('are staff commands', () => {
    for (const command of [say, stick, setprefix]) {
      expect(json(command).default_member_permissions).toBe(String(32));
      expect(command.execute).toBeTypeOf('function');
    }
  });

  it('say requires text and accepts a channel', () => {
    const data = json(say);
    expect(data.name).toBe('say');
    expect(data.options?.find((o) => o.name === 'text')?.required).toBe(true);
    expect(data.options?.find((o) => o.name === 'channel')?.required).toBeFalsy();
  });

  it('stick accepts text or a remove flag', () => {
    const names = (json(stick).options ?? []).map((o) => o.name);
    expect(names).toEqual(['text', 'remove']);
  });

  it('setprefix requires the new prefix', () => {
    const data = json(setprefix);
    expect(data.name).toBe('setprefix');
    expect(data.options?.[0]).toMatchObject({ name: 'prefix', required: true });
  });
});

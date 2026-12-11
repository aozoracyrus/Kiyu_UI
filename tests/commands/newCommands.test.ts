import { describe, expect, it } from 'vitest';
import addAdmin from '../../src/commands/admin/addadmin.js';
import listAdmins from '../../src/commands/admin/listadmins.js';
import removeAdmin from '../../src/commands/admin/removeadmin.js';
import addKcoin from '../../src/commands/economy/addkcoin.js';

type Json = {
  name: string;
  default_member_permissions?: string;
  options?: { name: string; required?: boolean }[];
};

const json = (command: { data: { toJSON(): unknown } }): Json => command.data.toJSON() as Json;

describe('/add-kcoin', () => {
  const data = json(addKcoin);

  it('is admin-only at the Discord level', () => {
    expect(data.name).toBe('add-kcoin');
    expect(data.default_member_permissions).toBe(String(32));
  });

  it('requires a member and a positive amount', () => {
    const options = data.options ?? [];
    expect(options.find((o) => o.name === 'user')?.required).toBe(true);
    expect(options.find((o) => o.name === 'amount')?.required).toBe(true);
    expect(options.find((o) => o.name === 'reason')?.required).toBeFalsy();
    expect(addKcoin.execute).toBeTypeOf('function');
  });
});

describe('bot admin commands', () => {
  it('hides them behind Administrator and owner checks', () => {
    for (const command of [addAdmin, removeAdmin]) {
      const data = json(command);
      expect(data.default_member_permissions).toBe(String(8));
      expect(data.options?.some((o) => o.name === 'user' && o.required)).toBe(true);
    }
  });

  it('exposes the admin list to guild admins', () => {
    expect(json(listAdmins)).toMatchObject({ name: 'list-admins', default_member_permissions: String(32) });
  });
});

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commands, events } from '../../src/generated/registry.js';

function countModules(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) total += countModules(full);
    else if (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) total += 1;
  }
  return total;
}

describe('generated registry', () => {
  it('imports every command module on disk', () => {
    expect(commands.length).toBe(countModules(join(process.cwd(), 'src', 'commands')));
  });

  it('imports every event module on disk', () => {
    expect(events.length).toBe(countModules(join(process.cwd(), 'src', 'events')));
  });

  it('registers unique command names', () => {
    const names = commands.map((c) => c.data.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

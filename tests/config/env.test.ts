import { describe, expect, it } from 'vitest';
import { EnvSchema } from '../../src/config/env.js';

function parse(overrides: Record<string, string>) {
  return EnvSchema.safeParse(overrides);
}

describe('LOG_LEVEL', () => {
  it('accepts a known level', () => {
    const result = parse({ LOG_LEVEL: 'warn' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.LOG_LEVEL).toBe('warn');
  });

  it('normalises case and surrounding whitespace', () => {
    const result = parse({ LOG_LEVEL: '  DEBUG ' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.LOG_LEVEL).toBe('debug');
  });

  it('rejects a typo instead of crashing pino at boot', () => {
    const result = parse({ LOG_LEVEL: 'inf9' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['LOG_LEVEL']);
    }
  });

  it('defaults to info when unset', () => {
    const result = parse({});
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.LOG_LEVEL).toBe('info');
  });
});

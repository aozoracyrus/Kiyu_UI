import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../../src/services/ai/router.ts', import.meta.url), 'utf8');

describe('AI reply shape', () => {
  it('answers with plain message content, not a card', () => {
    expect(source).not.toMatch(/\bcard\(/);
    expect(source).toMatch(/message\.reply\(\{ content: first/);
  });

  it('splits long answers to the message limit', () => {
    expect(source).toMatch(/splitTextForCV2\(result\.text, MESSAGE_LIMIT\)/);
    expect(source).toMatch(/const MESSAGE_LIMIT = 1900;/);
  });

  it('keeps mentions silent', () => {
    expect(source).toMatch(/allowedMentions: \{ parse: \[\], repliedUser: true \}/);
  });
});

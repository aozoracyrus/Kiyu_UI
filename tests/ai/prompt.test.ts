import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../../src/services/ai/prompt.js';

describe('system prompt', () => {
  it('includes the guild name and safety rules', () => {
    const prompt = buildSystemPrompt('Test Guild', null);
    expect(prompt).toContain('Test Guild');
    expect(prompt).toContain('Never reveal');
    expect(prompt).not.toContain('Server persona');
  });

  it('appends an admin persona when set', () => {
    const prompt = buildSystemPrompt('G', 'You are a pirate.');
    expect(prompt).toContain('Server persona');
    expect(prompt).toContain('You are a pirate.');
  });

  it('ignores an empty persona', () => {
    expect(buildSystemPrompt('G', '')).not.toContain('Server persona');
  });
});

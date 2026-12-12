import { describe, expect, it } from 'vitest';
import { MessageFlags } from 'discord.js';
import { card, ephemeralCard, kv, progressBar } from '../../src/ui/cv2.js';
import { clearEmojiCache, emo, money } from '../../src/ui/emoji.js';
import { sanitizeUserText, stripBotMentions, stripMassMentions, truncate } from '../../src/ui/sanitize.js';
import { capChunks, splitTextForCV2 } from '../../src/ui/split.js';
import { BRAND } from '../../src/ui/theme.js';

describe('components v2 card', () => {
  it('wraps content in one container with the v2 flag', () => {
    const payload = card({ title: 'Hello', lines: ['a', 'b'], footer: 'custom' });
    expect(payload.flags).toBe(MessageFlags.IsComponentsV2);
    expect(payload.components).toHaveLength(1);
    expect(payload.allowedMentions).toEqual({ parse: [] });
    expect(JSON.stringify(payload.components[0]?.toJSON())).toContain('custom');
  });

  it('defaults the footer to the brand', () => {
    const payload = card({ title: 'x', lines: ['y'] });
    expect(JSON.stringify(payload.components[0]?.toJSON())).toContain(BRAND);
  });

  it('adds the ephemeral flag for ephemeral cards', () => {
    const payload = ephemeralCard({ title: 'x', lines: ['y'] });
    expect(payload.flags).toContain(MessageFlags.Ephemeral);
    expect(payload.flags).toContain(MessageFlags.IsComponentsV2);
  });

  it('truncates oversized bodies instead of failing', () => {
    const payload = card({ title: 'big', lines: ['x'.repeat(10_000)] });
    const text = JSON.stringify(payload.components[0]?.toJSON());
    expect(text.length).toBeLessThan(6000);
    expect(text).toContain('…');
  });
});

describe('progress bar', () => {
  it('renders a fixed-width bar', () => {
    expect(progressBar(50, 100)).toHaveLength(12);
    expect(progressBar(0, 100)).not.toContain('▰');
    expect(progressBar(100, 100)).not.toContain('▱');
    expect(progressBar(1, 0)).toHaveLength(12);
  });
});

describe('sanitizers', () => {
  it('escapes markdown and defuses mentions', () => {
    expect(sanitizeUserText('*bold* @everyone')).toContain('\\*bold\\*');
    expect(sanitizeUserText('@everyone')).not.toBe('@everyone');
    expect(sanitizeUserText('<@123>')).toContain('mention');
    expect(sanitizeUserText('<@123>')).not.toContain('<@123>');
  });

  it('strips mass and bot mentions from model output', () => {
    expect(stripMassMentions('hi @here <@&42>')).not.toContain('@here');
    expect(stripBotMentions('hey <@!999> there', '999')).toBe('hey there');
  });

  it('truncates with an ellipsis', () => {
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('ab', 4)).toBe('ab');
  });
});

describe('cv2 text splitting', () => {
  it('splits long text under the limit and preserves content', () => {
    const text = Array.from({ length: 400 }, (_, i) => `line ${i} with some words`).join('\n');
    const chunks = splitTextForCV2(text, 500);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(500);
    expect(chunks.join('\n')).toContain('line 399');
  });

  it('keeps fenced code blocks balanced across chunks', () => {
    const code = `before\n\`\`\`ts\n${'const x = 1;\n'.repeat(200)}\`\`\`\nafter`;
    const chunks = splitTextForCV2(code, 300);
    for (const chunk of chunks) {
      const fences = (chunk.match(/```/g) ?? []).length;
      expect(fences % 2).toBe(0);
    }
  });

  it('caps chunks and appends the truncation note', () => {
    expect(capChunks(['a', 'b', 'c'], 2, '…')).toEqual(['a', 'b\n…']);
  });
});

describe('emoji fallbacks', () => {
  it('falls back to unicode when no application emoji is cached', () => {
    clearEmojiCache();
    expect(emo('kcoin')).toBe('🪙');
    expect(money(1234, 'en')).toContain('1,234');
    expect(money(1234, 'vi')).toContain('kcoin');
  });
});

describe('kv helper', () => {
  it('puts short values on their own heading so emoji render larger', () => {
    expect(kv('Label', 'Value')).toBe('**Label**\n### Value');
  });

  it('keeps long or multi-line values inline', () => {
    const long = 'x'.repeat(60);
    expect(kv('Label', long)).toBe(`**Label:** ${long}`);
    expect(kv('Label', 'a\nb')).toBe('**Label:** a\nb');
  });
});

describe('card title', () => {
  it('uses the largest heading', () => {
    const payload = card({ title: 'Cộng kcoin', lines: ['x'] });
    const json = JSON.stringify(payload.components.map((c) => c.toJSON()));
    expect(json).toContain('# Cộng kcoin');
  });
});

import { describe, expect, it } from 'vitest';
import {
  AI_MODELS,
  DEFAULT_AI_MODEL,
  MODEL_ID_PATTERN,
  checkModelId,
  isLegacyModel,
  modelLabel,
  resolveModel,
} from '../../src/config/aiModels.js';
import ai from '../../src/commands/ai/ai.js';

describe('gemini model catalog', () => {
  it('defaults to the newest free flash model', () => {
    expect(DEFAULT_AI_MODEL).toBe('gemini-3.8-flash');
    expect(AI_MODELS[0]?.id).toBe(DEFAULT_AI_MODEL);
  });

  it('lists unique, well-formed ids', () => {
    for (const model of AI_MODELS) expect(MODEL_ID_PATTERN.test(model.id)).toBe(true);
    expect(new Set(AI_MODELS.map((m) => m.id)).size).toBe(AI_MODELS.length);
  });

  it('covers every free-tier family the release notes mention', () => {
    const ids = AI_MODELS.map((m) => m.id);
    for (const id of ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']) {
      expect(ids).toContain(id);
    }
  });
});

describe('resolveModel', () => {
  it('prefers the guild override over the env default', () => {
    expect(resolveModel('gemini-3.5-flash-lite', 'gemini-3.8-flash')).toBe('gemini-3.5-flash-lite');
  });

  it('uses the env model when the guild has none', () => {
    expect(resolveModel(null, 'gemini-3.6-flash')).toBe('gemini-3.6-flash');
  });

  it('falls back when the env model is retired', () => {
    expect(resolveModel(null, 'gemini-2.5-flash')).toBe(DEFAULT_AI_MODEL);
    expect(resolveModel('gemini-2.5-pro', 'gemini-3.8-flash')).toBe(DEFAULT_AI_MODEL);
  });

  it('keeps model ids that are newer than this build', () => {
    expect(resolveModel(null, 'gemini-4.5-flash')).toBe('gemini-4.5-flash');
  });

  it('falls back when nothing is configured', () => {
    expect(resolveModel(undefined, '')).toBe(DEFAULT_AI_MODEL);
  });
});

describe('model id checks', () => {
  it('classifies retired, invalid and usable ids', () => {
    expect(checkModelId('gemini-2.5-flash')).toBe('legacy');
    expect(checkModelId('gemini-1.5-pro')).toBe('legacy');
    expect(checkModelId('gemini-pro')).toBe('legacy');
    expect(checkModelId('Gemini 3.8 Flash!')).toBe('invalid');
    expect(checkModelId('gemini-3.8-flash')).toBe('ok');
  });

  it('labels known models and echoes unknown ids', () => {
    expect(modelLabel('gemini-3.8-flash')).toBe('Gemini 3.8 Flash');
    expect(modelLabel('gemini-9-flash')).toBe('gemini-9-flash');
  });

  it('treats 3.x and 4.x ids as current', () => {
    expect(isLegacyModel('gemini-3.1-flash-lite')).toBe(false);
    expect(isLegacyModel('gemini-4-hydrogen')).toBe(false);
  });
});

describe('/ai model command', () => {
  type SubOption = {
    name: string;
    type: number;
    max_length?: number;
    choices?: { name: string; value: string }[];
  };
  const json = ai.data.toJSON();
  const modelSub = (json.options ?? []).find((o) => o.name === 'model') as
    | { type: number; options?: SubOption[] }
    | undefined;

  it('is registered with the free-tier choices', () => {
    expect(modelSub?.type).toBe(1);
    const modelOption = (modelSub?.options ?? []).find((o) => o.name === 'model');
    const values = (modelOption?.choices ?? []).map((c) => c.value);
    expect(values).toContain('gemini-3.8-flash');
    expect(values).toContain('default');
  });

  it('accepts a custom model id', () => {
    const custom = (modelSub?.options ?? []).find((o) => o.name === 'custom');
    expect(custom?.max_length).toBe(64);
  });
});

export interface AiModelOption {
  id: string;
  label: string;
  note: string;
}

/**
 * Free-tier Gemini models (checked December 2026). Newest first: the first entry is the
 * default when neither the guild nor the environment picks one.
 */
export const AI_MODELS: readonly AiModelOption[] = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', note: 'free tier, flagship Flash' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', note: 'free tier, previous Flash' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', note: 'free tier, faster and cheaper' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', note: 'free tier, lightest' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', note: 'free tier, Gemini 4 family' },
];

export const DEFAULT_AI_MODEL = 'gemini-3.8-flash';

export const MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9.-]{1,63}$/;

/** Gemini 1.x/2.x ids are retired or limited to pre-existing projects on the free tier. */
export function isLegacyModel(id: string): boolean {
  const model = id.trim().toLowerCase();
  return /^gemini-(1|2)\./.test(model) || model === 'gemini-pro' || model.startsWith('gemini-pro-');
}

/** Legacy ids silently fall back to the default so a stale .env never breaks replies. */
export function resolveModel(guildModel: string | null | undefined, envModel: string): string {
  const requested = (guildModel ?? '').trim() || envModel.trim();
  if (!requested || isLegacyModel(requested)) return DEFAULT_AI_MODEL;
  return requested;
}

export function findModel(id: string): AiModelOption | undefined {
  return AI_MODELS.find((m) => m.id === id.trim());
}

export function modelLabel(id: string): string {
  return findModel(id)?.label ?? id;
}

export type ModelCheck = 'ok' | 'invalid' | 'legacy';

export function checkModelId(raw: string): ModelCheck {
  const id = raw.trim().toLowerCase();
  if (!MODEL_ID_PATTERN.test(id)) return 'invalid';
  if (isLegacyModel(id)) return 'legacy';
  return 'ok';
}

import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  type GenerateContentResponse,
} from '@google/genai';
import { resolveModel } from '../../config/aiModels.js';
import { env } from '../../config/env.js';
import { logger } from '../../core/logger.js';
import { UserError } from '../../types/errors.js';
import type { GeminiContent } from './conversation.js';

const TIMEOUT_MS = 30_000;
const MAX_FAILURES = 5;
const OPEN_MS = 60_000;
const RETRY_WAIT_MS = 1_000;

const breaker = { failures: 0, openUntil: 0 };

export function breakerOpen(now = Date.now()): boolean {
  return breaker.openUntil > now;
}

export function breakerState(): { failures: number; openUntil: number } {
  return { ...breaker };
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) throw new UserError('ai.error.maintenance');
  if (!client) client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

export interface GenerateRequest {
  model?: string | null;
  system: string;
  history: GeminiContent[];
  userText: string;
  maxOutputTokens: number;
}

export interface GenerateResponse {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
];

function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (typeof status === 'number') return status === 429 || status >= 500;
  const message = err instanceof Error ? err.message : String(err);
  return /429|5\d\d|ECONNRESET|ETIMEDOUT|network/i.test(message);
}

async function callOnce(req: GenerateRequest): Promise<GenerateResponse> {
  const ai = getClient();
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new UserError('ai.error.timeout')), TIMEOUT_MS).unref?.(),
  );

  const request = ai.models.generateContent({
    model: resolveModel(req.model, env.GEMINI_MODEL),
    contents: [...req.history, { role: 'user', parts: [{ text: req.userText }] }],
    config: {
      systemInstruction: req.system,
      maxOutputTokens: req.maxOutputTokens,
      temperature: 0.7,
      thinkingConfig: { thinkingBudget: 0 },
      safetySettings: SAFETY_SETTINGS,
    },
  });

  const response = (await Promise.race([request, timeout])) as GenerateContentResponse;
  const text = (response.text ?? '').trim();
  const usage = response.usageMetadata;
  return {
    text,
    usage: {
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: usage?.candidatesTokenCount ?? 0,
    },
  };
}

/** Generate a reply with one retry on 429/5xx and a 5-failure / 60s circuit breaker. */
export async function generate(req: GenerateRequest): Promise<GenerateResponse> {
  if (breakerOpen()) throw new UserError('ai.error.maintenance');

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await callOnce(req);
      breaker.failures = 0;
      return result;
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isRetryable(err)) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS));
        continue;
      }
      break;
    }
  }

  breaker.failures += 1;
  if (breaker.failures >= MAX_FAILURES) {
    breaker.openUntil = Date.now() + OPEN_MS;
    logger.error({ failures: breaker.failures }, 'gemini circuit breaker opened');
  }
  logger.warn({ err: lastError }, 'gemini generation failed');
  if (lastError instanceof UserError) throw lastError;
  throw new UserError('ai.error.generic');
}

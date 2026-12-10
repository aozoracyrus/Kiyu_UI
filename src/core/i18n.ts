import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import type { Locale } from '../config/defaults.js';

type Dict = Record<string, string>;

function loadLocale(locale: Locale): Dict {
  const candidates = [
    resolve(process.cwd(), 'locales', `${locale}.json`),
    fileURLToPath(new URL(`../../locales/${locale}.json`, import.meta.url)),
  ];
  for (const path of candidates) {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as Dict;
    } catch {
      // try the next candidate
    }
  }
  logger.error({ locale, candidates }, 'failed to load locale file');
  return {};
}

const dictionaries: Record<Locale, Dict> = {
  vi: loadLocale('vi'),
  en: loadLocale('en'),
};

const warned = new Set<string>();

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

/** Translate a dot-key for a locale, falling back to vi then the key itself. */
export function t(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const primary = dictionaries[locale]?.[key];
  if (primary !== undefined) return interpolate(primary, vars);

  const fallback = dictionaries.vi[key];
  if (fallback !== undefined) {
    if (!warned.has(`${locale}:${key}`)) {
      warned.add(`${locale}:${key}`);
      logger.warn({ locale, key }, 'missing locale key, using vi fallback');
    }
    return interpolate(fallback, vars);
  }

  if (!warned.has(`*:${key}`)) {
    warned.add(`*:${key}`);
    logger.warn({ key }, 'missing locale key');
  }
  return key;
}

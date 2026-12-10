const UNITS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/**
 * Parse durations like `10m`, `2h`, `1d12h`, `1w`. Returns milliseconds or null.
 * Rejects unknown characters, zero, and negative values.
 */
export function parseDuration(input: string): number | null {
  const text = input.trim().toLowerCase();
  if (!text) return null;

  const re = /(\d+)\s*([smhdw])/g;
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    matched = true;
    const value = Number(match[1]);
    const unit = match[2] as string;
    total += value * (UNITS[unit] ?? 0);
  }

  if (!matched) return null;
  const leftover = text.replace(re, '').trim();
  if (leftover.length > 0) return null;
  if (total <= 0) return null;
  return total;
}

/** Human-readable duration for cards, e.g. 5400000 → "1h 30m". */
export function formatDuration(ms: number): string {
  if (ms <= 0) return '0s';
  const parts: string[] = [];
  let rest = ms;
  const units: [string, number][] = [
    ['d', UNITS.d as number],
    ['h', UNITS.h as number],
    ['m', UNITS.m as number],
    ['s', UNITS.s as number],
  ];
  for (const [label, size] of units) {
    const value = Math.floor(rest / size);
    if (value > 0) {
      parts.push(`${value}${label}`);
      rest -= value * size;
    }
  }
  return parts.join(' ');
}

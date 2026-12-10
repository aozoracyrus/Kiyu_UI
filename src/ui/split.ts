const FENCE = '```';

/** Returns the currently-open fence language, or null when all fences are closed. */
function scanFence(text: string, initial: string | null): string | null {
  let open = initial;
  const re = /```([^\n`]*)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (open === null) open = (match[1] ?? '').trim();
    else open = null;
  }
  return open;
}

function findCut(text: string, available: number): number {
  const minCut = Math.floor(available * 0.4);

  const candidates = [
    text.lastIndexOf('\n\n', available),
    text.lastIndexOf('\n', available),
    text.lastIndexOf('. ', available),
    text.lastIndexOf('! ', available),
    text.lastIndexOf('? ', available),
    text.lastIndexOf(' ', available),
  ];
  for (const idx of candidates) {
    if (idx >= minCut) {
      // keep the sentence terminator on the left side
      return idx + (text[idx] === '.' || text[idx] === '!' || text[idx] === '?' ? 1 : 0);
    }
  }
  return available;
}

/**
 * Split text into Components V2-safe chunks. Prefers paragraph → line → sentence →
 * space boundaries and keeps fenced code blocks intact by closing/reopening them.
 */
export function splitTextForCV2(text: string, limit = 3800): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (limit < 200) throw new Error('splitTextForCV2 limit too small');

  const chunks: string[] = [];
  let rest = normalized;
  let openFence: string | null = null;

  while (rest.length > 0) {
    const prefix = openFence !== null ? `${FENCE}${openFence}\n` : '';
    const available = limit - prefix.length;

    if (rest.length <= available) {
      chunks.push(prefix + rest);
      break;
    }

    const cut = findCut(rest, available);
    let chunk = rest.slice(0, cut);
    const nextFence = scanFence(chunk, openFence);
    if (nextFence !== null) chunk += `\n${FENCE}`;

    chunks.push(prefix + chunk);
    openFence = nextFence;
    rest = rest.slice(cut).replace(/^\n+/, '');
  }

  return chunks.filter((c) => c.trim().length > 0);
}

/** Cap the number of chunks, appending a localized truncation note to the last one. */
export function capChunks(chunks: string[], max: number, note: string): string[] {
  if (chunks.length <= max) return chunks;
  const kept = chunks.slice(0, max);
  const last = kept[max - 1] ?? '';
  kept[max - 1] = `${last}\n${note}`;
  return kept;
}

import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { SLOT_SYMBOLS } from '../../src/services/gambling/slots/constants.js';

interface GifEncoder {
  writeFrame(
    index: Uint8Array,
    width: number,
    height: number,
    options: Record<string, unknown>,
  ): void;
  finish(): void;
  bytes(): Uint8Array;
}

const require = createRequire(import.meta.url);
const gifenc = require('gifenc') as {
  GIFEncoder: () => GifEncoder;
  quantize: (
    rgba: Uint8Array,
    colors: number,
    options: { format: string; oneBitAlpha?: boolean },
  ) => number[][];
  applyPalette: (rgba: Uint8Array, palette: number[][], format: string) => Uint8Array;
};

const SIZE = 72;
const FRAMES = 12;
const ROWS_PER_FRAME = 48;
const DELAY_MS = 70;
const SYMBOLS_DIR = join(process.cwd(), 'assets', 'emojis', 'generated');
const OUT_DIR = join(process.cwd(), 'assets', 'slots');

function readSymbol(name: string, data: Buffer): Buffer {
  const png = PNG.sync.read(data);
  if (png.width !== SIZE || png.height !== SIZE) {
    throw new Error(`${name}.png is ${png.width}x${png.height}, expected ${SIZE}x${SIZE}`);
  }
  return png.data;
}

/** One vertical strip of every slot symbol; a window scrolling over it reads as a spinning reel. */
function buildFrames(strip: Buffer): Buffer[] {
  const rowBytes = SIZE * 4;
  const totalRows = SIZE * SLOT_SYMBOLS.length;
  const frames: Buffer[] = [];

  for (let frame = 0; frame < FRAMES; frame++) {
    const offset = (frame * ROWS_PER_FRAME) % totalRows;
    const out = Buffer.alloc(SIZE * rowBytes);
    for (let y = 0; y < SIZE; y++) {
      const srcRow = (offset + y) % totalRows;
      strip.copy(out, y * rowBytes, srcRow * rowBytes, (srcRow + 1) * rowBytes);
    }
    frames.push(out);
  }

  return frames;
}

async function main(): Promise<void> {
  const strip = Buffer.alloc(SIZE * SIZE * 4 * SLOT_SYMBOLS.length);
  for (const [index, symbol] of SLOT_SYMBOLS.entries()) {
    const data = await readFile(join(SYMBOLS_DIR, `${symbol.emoji}.png`));
    readSymbol(symbol.emoji, data).copy(strip, index * SIZE * SIZE * 4);
  }

  const frames = buildFrames(strip);
  const combined = new Uint8Array(SIZE * SIZE * 4 * frames.length);
  frames.forEach((frame, index) => combined.set(frame, index * frame.length));

  const palette = gifenc.quantize(combined, 128, { format: 'rgba4444', oneBitAlpha: true });
  const transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0);

  const gif = gifenc.GIFEncoder();
  for (const frame of frames) {
    gif.writeFrame(gifenc.applyPalette(frame, palette, 'rgba4444'), SIZE, SIZE, {
      palette,
      delay: DELAY_MS,
      repeat: 0,
      transparent: transparentIndex >= 0,
      transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
    });
  }
  gif.finish();

  await mkdir(OUT_DIR, { recursive: true });
  const bytes = Buffer.from(gif.bytes());
  await writeFile(join(OUT_DIR, 'spin.gif'), bytes);
  console.log(
    `wrote assets/slots/spin.gif (${SIZE}x${SIZE}, ${frames.length} frames, ${bytes.length} bytes)`,
  );
}

await main();

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { SLOT_SYMBOLS } from '../../src/services/gambling/slots/constants.js';

// gifenc ships CommonJS only and has no type definitions.
interface GifEncoder {
  writeFrame(
    index: Uint8Array,
    width: number,
    height: number,
    options: { palette: number[][]; delay: number; repeat: number },
  ): void;
  finish(): void;
  bytes(): Uint8Array;
}

const require = createRequire(import.meta.url);
const gifenc = require('gifenc') as {
  GIFEncoder: () => GifEncoder;
  quantize: (rgba: Uint8Array, colors: number, options: { format: string }) => number[][];
  applyPalette: (rgba: Uint8Array, palette: number[][], format: string) => Uint8Array;
};

const CELL = 96;
const PAD = 4;
const WIDTH = CELL + PAD * 2;
const HEIGHT = CELL * 3 + PAD * 2;
const STEP = CELL / 2;
const FRAMES = (CELL * SLOT_SYMBOLS.length) / STEP;
const DELAY_MS = 50;
const BLUR_TAPS = [-6, -2, 2, 6];
const BG = [30, 31, 34] as const;
const LINE = [241, 196, 15] as const;
const BORDER = [58, 61, 67] as const;

const SRC_DIR = join(process.cwd(), 'assets', 'emojis', 'generated');
const OUT_DIR = join(process.cwd(), 'assets', 'slots');
const OUT_FILE = join(OUT_DIR, 'spin.gif');

function resize(src: PNG, size: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.min(src.width - 1, Math.max(0, ((x + 0.5) * src.width) / size - 0.5));
      const sy = Math.min(src.height - 1, Math.max(0, ((y + 0.5) * src.height) / size - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(src.width - 1, x0 + 1);
      const y1 = Math.min(src.height - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const at = (px: number, py: number, c: number): number => src.data[(py * src.width + px) * 4 + c]!;
      for (let c = 0; c < 4; c++) {
        const top = at(x0, y0, c) * (1 - fx) + at(x1, y0, c) * fx;
        const bottom = at(x0, y1, c) * (1 - fx) + at(x1, y1, c) * fx;
        out[(y * size + x) * 4 + c] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return out;
}

function put(rgba: Uint8Array, x: number, y: number, color: readonly number[]): void {
  const i = (y * WIDTH + x) * 4;
  rgba[i] = color[0]!;
  rgba[i + 1] = color[1]!;
  rgba[i + 2] = color[2]!;
  rgba[i + 3] = 255;
}

function fill(rgba: Uint8Array, color: readonly number[]): void {
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) put(rgba, x, y, color);
}

function compose(symbols: Uint8ClampedArray[], offset: number): Uint8Array {
  const rgba = new Uint8Array(WIDTH * HEIGHT * 4);
  fill(rgba, BG);

  for (let y = PAD; y < PAD + CELL * 3; y++) {
    for (let x = 0; x < CELL; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const tap of BLUR_TAPS) {
        const stripY = (offset + (y - PAD) + tap + CELL * symbols.length) % (CELL * symbols.length);
        const symbol = symbols[Math.floor(stripY / CELL)]!;
        const s = ((stripY % CELL) * CELL + x) * 4;
        if (symbol[s + 3]! < 128) {
          r += BG[0];
          g += BG[1];
          b += BG[2];
        } else {
          r += symbol[s]!;
          g += symbol[s + 1]!;
          b += symbol[s + 2]!;
        }
      }
      const taps = BLUR_TAPS.length;
      put(rgba, PAD + x, y, [Math.round(r / taps), Math.round(g / taps), Math.round(b / taps)]);
    }
  }

  for (let x = 0; x < WIDTH; x++) {
    for (const y of [PAD + CELL - 1, PAD + CELL, PAD + CELL * 2 - 1, PAD + CELL * 2]) {
      put(rgba, x, y, LINE);
    }
  }
  for (let x = 0; x < WIDTH; x++) {
    put(rgba, x, 0, BORDER);
    put(rgba, x, HEIGHT - 1, BORDER);
  }
  for (let y = 0; y < HEIGHT; y++) {
    put(rgba, 0, y, BORDER);
    put(rgba, WIDTH - 1, y, BORDER);
  }

  return rgba;
}

async function main(): Promise<void> {
  const symbols: Uint8ClampedArray[] = [];
  for (const symbol of SLOT_SYMBOLS) {
    const png = PNG.sync.read(await readFile(join(SRC_DIR, `${symbol.id}.png`)));
    symbols.push(resize(png, CELL));
  }

  const frames: Uint8Array[] = [];
  for (let f = 0; f < FRAMES; f++) frames.push(compose(symbols, f * STEP));

  const combined = new Uint8Array(WIDTH * HEIGHT * 4 * frames.length);
  frames.forEach((frame, i) => combined.set(frame, i * frame.length));
  const palette = gifenc.quantize(combined, 128, { format: 'rgb565' });

  const gif = gifenc.GIFEncoder();
  for (const frame of frames) {
    const index = gifenc.applyPalette(frame, palette, 'rgb565');
    gif.writeFrame(index, WIDTH, HEIGHT, { palette, delay: DELAY_MS, repeat: 0 });
  }
  gif.finish();

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, gif.bytes());
  console.log(`wrote ${OUT_FILE} (${WIDTH}x${HEIGHT}, ${frames.length} frames, ${gif.bytes().length} bytes)`);
}

await main();

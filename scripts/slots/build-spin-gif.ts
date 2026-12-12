import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { EMOJI_ASSETS } from '../emoji/assets.js';
import { SLOT_SYMBOLS } from '../../src/services/gambling/slots/constants.js';

const SIZE = 128;
const FRAMES = 16;
const ROWS_PER_FRAME = SIZE / 2;
const DELAY_MS = 55;
const PALETTE_COLORS = 256;
const SVG_DIR = join(process.cwd(), 'assets', 'emojis', 'vendor', 'twemoji', 'svg');
const OUT_DIR = join(process.cwd(), 'assets', 'slots');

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
const { Resvg } = require('@resvg/resvg-js') as {
  Resvg: new (
    svg: string,
    options: Record<string, unknown>,
  ) => { render(): { asPng(): Buffer } };
};
const gifenc = require('gifenc') as {
  GIFEncoder: () => GifEncoder;
  quantize: (
    rgba: Uint8Array,
    colors: number,
    options: { format: string; oneBitAlpha?: boolean },
  ) => number[][];
  applyPalette: (rgba: Uint8Array, palette: number[][], format: string) => Uint8Array;
};

const CODEPOINTS = new Map(
  EMOJI_ASSETS.filter((asset) => asset.file?.includes('/twemoji/')).map((asset) => [
    asset.name,
    asset.file!.split('/').pop()!.replace(/\.png$/, ''),
  ]),
);

/** Rasterise the Twemoji SVG so the reel is vector-sharp instead of an upscaled 72px PNG. */
async function loadSymbol(name: string): Promise<Buffer> {
  const emoji = CODEPOINTS.get(name);
  if (!emoji) throw new Error(`no twemoji codepoint for slot symbol ${name}`);
  const svg = await readFile(join(SVG_DIR, `${emoji}.svg`), 'utf8');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: SIZE } }).render().asPng();
  const parsed = PNG.sync.read(png);
  return toSquare(parsed.data, parsed.width, parsed.height);
}

/** Some Twemoji SVGs are wider than tall; centre them on a transparent square canvas. */
function toSquare(data: Buffer, width: number, height: number): Buffer {
  if (width === SIZE && height === SIZE) return data;
  if (width > SIZE || height > SIZE) throw new Error(`rasterised ${width}x${height} exceeds ${SIZE}`);

  const out = Buffer.alloc(SIZE * SIZE * 4);
  const x = Math.floor((SIZE - width) / 2);
  const y = Math.floor((SIZE - height) / 2);
  for (let row = 0; row < height; row++) {
    const src = row * width * 4;
    const dst = ((y + row) * SIZE + x) * 4;
    data.copy(out, dst, src, src + width * 4);
  }
  return out;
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
    const data = await loadSymbol(symbol.emoji);
    data.copy(strip, index * SIZE * SIZE * 4);
  }

  const frames = buildFrames(strip);
  const combined = new Uint8Array(SIZE * SIZE * 4 * frames.length);
  frames.forEach((frame, index) => combined.set(frame, index * frame.length));

  const palette = gifenc.quantize(combined, PALETTE_COLORS, {
    format: 'rgba4444',
    oneBitAlpha: true,
  });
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
  if (bytes.length > 256 * 1024) {
    throw new Error(`spin.gif is ${bytes.length} bytes, Discord rejects anything above 256 KB`);
  }
  await writeFile(join(OUT_DIR, 'spin.gif'), bytes);
  console.log(
    `wrote assets/slots/spin.gif (${SIZE}x${SIZE}, ${frames.length} frames, ${bytes.length} bytes)`,
  );
}

await main();

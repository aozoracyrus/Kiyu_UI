import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PNG } from 'pngjs';

// gifenc ships CommonJS only and has no type definitions.
interface GifEncoder {
  writeFrame(
    index: Uint8Array,
    width: number,
    height: number,
    options: {
      palette: number[][];
      delay: number;
      repeat: number;
      transparent?: boolean;
      transparentIndex?: number;
    },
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

type RGB = readonly [number, number, number];

const COIN_SIZE = 128;
const COIN_RADIUS = 62;
const GOLD_LIGHT: RGB = [255, 232, 168];
const GOLD_MID: RGB = [240, 190, 80];
const GOLD_DARK: RGB = [176, 116, 24];
const RIM_LIGHT: RGB = [255, 214, 120];
const RIM_DARK: RGB = [150, 94, 18];
const ENGRAVE: RGB = [196, 146, 52];
const ENGRAVE_LIGHT: RGB = [255, 246, 206];

const TOSS_WIDTH = 168;
const TOSS_HEIGHT = 200;
const TOSS_FRAMES = 18;
const TOSS_DELAY_MS = 55;
const TOSS_COIN_RADIUS = 44;
const TOSS_BASE_Y = 148;
const TOSS_HEIGHT_PX = 104;
const SUPERSAMPLE = 2;

const ASSETS = join(process.cwd(), 'assets', 'coin');

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : clamp01(((px - ax) * dx + (py - ay) * dy) / length);
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return Math.hypot(px - cx, py - cy);
}

function ringDistance(u: number, v: number, cx: number, cy: number, radius: number): number {
  return Math.abs(Math.hypot(u - cx, v - cy) - radius);
}

const HAIR_STRANDS: [number, number, number, number][] = [
  [-0.74, -0.6, -0.34, -0.28],
  [-0.56, -0.78, -0.18, -0.42],
  [-0.14, -0.86, 0.04, -0.46],
  [0.22, -0.82, 0.36, -0.34],
  [0.56, -0.7, 0.44, -0.28],
];

/** Distance to the engraved chibi face strokes, in coin units. */
function faceDistance(u: number, v: number): number {
  let best = Infinity;
  const add = (distance: number): void => {
    best = Math.min(best, distance);
  };

  add(ringDistance(u, v, 0, 0, 0.84));
  add(ringDistance(u, v, -0.31, -0.02, 0.16));
  add(ringDistance(u, v, 0.31, -0.02, 0.16));
  if (v > 0.3) {
    add(ringDistance(u, v, -0.06, 0.3, 0.065));
    add(ringDistance(u, v, 0.06, 0.3, 0.065));
  }
  if (v > 0.42) add(ringDistance(u, v, 0, 0.42, 0.24));
  add(segmentDistance(u, v, 0, 0.42, 0, 0.66));
  if (v < -0.3) add(ringDistance(u, v, 0, -0.05, 0.8));
  if (v > -0.36) add(ringDistance(u, v, 0, 0.02, 0.63));
  add(segmentDistance(u, v, 0.04, -0.9, 0.02, -0.36));
  for (const [ax, ay, bx, by] of HAIR_STRANDS) add(segmentDistance(u, v, ax, ay, bx, by));

  return best;
}

function coinPixel(u: number, v: number, heads: boolean): { color: RGB; alpha: number } | null {
  const d2 = u * u + v * v;
  if (d2 > 1) return null;

  const alpha = clamp01((1 - Math.sqrt(d2)) * COIN_RADIUS);
  const shade = (v + 1) / 2;
  let color: RGB = mix(GOLD_LIGHT, GOLD_DARK, shade);

  if (d2 > 0.8) {
    color = mix(RIM_LIGHT, RIM_DARK, shade);
    if (d2 > 0.95) color = mix(color, [90, 56, 10], 0.5);
  } else if (heads) {
    color = mix(GOLD_LIGHT, GOLD_MID, 0.18 + shade * 0.42);
    const distance = faceDistance(u, v);
    if (distance < 0.05) color = mix(color, ENGRAVE_LIGHT, 0.28 * (1 - distance / 0.05));
    if (distance < 0.019) color = mix(color, ENGRAVE, 0.9);
    if (Math.hypot(u + 0.25, v + 0.09) < 0.032) color = mix(color, ENGRAVE_LIGHT, 0.85);
    if (Math.hypot(u - 0.25, v + 0.09) < 0.032) color = mix(color, ENGRAVE_LIGHT, 0.85);
  } else if (d2 > 0.52 && d2 < 0.6) {
    color = mix(color, GOLD_DARK, 0.35);
  }

  const glossU = (u + 0.34) / 0.52;
  const glossV = (v + 0.42) / 0.3;
  const gloss = glossU * glossU + glossV * glossV;
  if (gloss < 1 && d2 < 0.9) color = mix(color, [255, 250, 224], 0.18 * (1 - gloss));

  return { color, alpha };
}

interface Layer {
  width: number;
  height: number;
  data: Float32Array;
}

function createLayer(width: number, height: number): Layer {
  return { width, height, data: new Float32Array(width * height * 4) };
}

/** Straight-alpha "over" compositing into a transparent layer. */
function drawCoin(layer: Layer, cx: number, cy: number, rx: number, ry: number, heads: boolean): void {
  const left = Math.max(0, Math.floor(cx - rx - 2));
  const right = Math.min(layer.width - 1, Math.ceil(cx + rx + 2));
  const top = Math.max(0, Math.floor(cy - ry - 2));
  const bottom = Math.min(layer.height - 1, Math.ceil(cy + ry + 2));

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const pixel = coinPixel((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry, heads);
      if (!pixel) continue;
      const i = (y * layer.width + x) * 4;
      const srcA = pixel.alpha;
      const dstA = layer.data[i + 3]!;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 0) continue;
      for (let c = 0; c < 3; c++) {
        layer.data[i + c] =
          (pixel.color[c]! * srcA + layer.data[i + c]! * dstA * (1 - srcA)) / outA;
      }
      layer.data[i + 3] = outA;
    }
  }
}

function downsample(layer: Layer, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const factor = layer.width / width;
  const samples = factor * factor;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < factor; sy++) {
        for (let sx = 0; sx < factor; sx++) {
          const i = ((y * factor + sy) * layer.width + (x * factor + sx)) * 4;
          const alpha = layer.data[i + 3]!;
          r += layer.data[i]! * alpha;
          g += layer.data[i + 1]! * alpha;
          b += layer.data[i + 2]! * alpha;
          a += alpha;
        }
      }
      const alpha = a / samples;
      const out = (y * width + x) * 4;
      if (alpha < 0.5) continue;
      rgba[out] = Math.round(r / a);
      rgba[out + 1] = Math.round(g / a);
      rgba[out + 2] = Math.round(b / a);
      rgba[out + 3] = 255;
    }
  }
  return rgba;
}

function renderStatic(heads: boolean): Buffer {
  const layer = createLayer(COIN_SIZE, COIN_SIZE);
  drawCoin(layer, COIN_SIZE / 2, COIN_SIZE / 2, COIN_RADIUS + 1, COIN_RADIUS + 1, heads);
  const png = new PNG({ width: COIN_SIZE, height: COIN_SIZE });
  png.data = Buffer.from(downsample(layer, COIN_SIZE, COIN_SIZE));
  return PNG.sync.write(png);
}

function renderTossFrames(): Uint8Array[] {
  const frames: Uint8Array[] = [];
  for (let f = 0; f < TOSS_FRAMES; f++) {
    const t = f / (TOSS_FRAMES - 1);
    const lift = Math.sin(Math.PI * t);
    const cy = TOSS_BASE_Y - TOSS_HEIGHT_PX * lift;
    const theta = t * Math.PI * 2 * 2;
    const ry = Math.max(2.5, TOSS_COIN_RADIUS * Math.abs(Math.cos(theta)));
    const heads = Math.cos(theta) >= 0;

    const layer = createLayer(TOSS_WIDTH * SUPERSAMPLE, TOSS_HEIGHT * SUPERSAMPLE);
    drawCoin(
      layer,
      (TOSS_WIDTH * SUPERSAMPLE) / 2,
      cy * SUPERSAMPLE,
      TOSS_COIN_RADIUS * SUPERSAMPLE,
      ry * SUPERSAMPLE,
      heads,
    );
    frames.push(downsample(layer, TOSS_WIDTH, TOSS_HEIGHT));
  }
  return frames;
}

async function main(): Promise<void> {
  await mkdir(ASSETS, { recursive: true });
  await writeFile(join(ASSETS, 'heads.png'), renderStatic(true));
  await writeFile(join(ASSETS, 'tails.png'), renderStatic(false));

  const frames = renderTossFrames();
  const combined = new Uint8Array(TOSS_WIDTH * TOSS_HEIGHT * 4 * frames.length);
  frames.forEach((frame, i) => combined.set(frame, i * frame.length));
  const palette = gifenc.quantize(combined, 128, { format: 'rgba4444', oneBitAlpha: true });
  const transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0);

  const gif = gifenc.GIFEncoder();
  for (const frame of frames) {
    const index = gifenc.applyPalette(frame, palette, 'rgba4444');
    gif.writeFrame(index, TOSS_WIDTH, TOSS_HEIGHT, {
      palette,
      delay: TOSS_DELAY_MS,
      repeat: 0,
      transparent: transparentIndex >= 0,
      transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
    });
  }
  gif.finish();
  await writeFile(join(ASSETS, 'toss.gif'), gif.bytes());

  console.log(
    `wrote heads.png, tails.png and toss.gif (${TOSS_WIDTH}x${TOSS_HEIGHT}, ${frames.length} frames, transparent index ${transparentIndex}, ${gif.bytes().length} bytes)`,
  );
}

await main();

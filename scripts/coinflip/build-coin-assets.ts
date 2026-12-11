import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PNG } from 'pngjs';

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

type RGB = readonly [number, number, number];

const COIN_SIZE = 128;
const COIN_RADIUS = 62;
const FACE_RADIUS = 0.76;
const GOLD_LIGHT: RGB = [255, 232, 168];
const GOLD_MID: RGB = [240, 190, 80];
const GOLD_DARK: RGB = [176, 116, 24];
const RIM_LIGHT: RGB = [255, 214, 120];
const RIM_DARK: RGB = [150, 94, 18];

const TOSS_WIDTH = 168;
const TOSS_HEIGHT = 200;
const TOSS_FRAMES = 18;
const TOSS_DELAY_MS = 60;
const TOSS_COIN_RADIUS = 44;
const TOSS_BASE_Y = 148;
const TOSS_HEIGHT_PX = 104;
const BG_TOP: RGB = [28, 29, 33];
const BG_BOTTOM: RGB = [17, 18, 20];

const ASSETS = join(process.cwd(), 'assets', 'coin');

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

function sample(image: Image, u: number, v: number): RGB {
  const x = Math.max(0, Math.min(image.width - 1, (u * 0.5 + 0.5) * (image.width - 1)));
  const y = Math.max(0, Math.min(image.height - 1, (v * 0.5 + 0.5) * (image.height - 1)));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (px: number, py: number, c: number): number => image.data[(py * image.width + px) * 4 + c]!;
  const out: number[] = [];
  for (let c = 0; c < 3; c++) {
    const top = at(x0, y0, c) * (1 - fx) + at(x1, y0, c) * fx;
    const bottom = at(x0, y1, c) * (1 - fx) + at(x1, y1, c) * fx;
    out.push(top * (1 - fy) + bottom * fy);
  }
  return [out[0]!, out[1]!, out[2]!];
}

function coinPixel(u: number, v: number, avatar: Image, heads: boolean): { color: RGB; alpha: number } | null {
  const d2 = u * u + v * v;
  if (d2 > 1) return null;

  const alpha = clamp01((1 - Math.sqrt(d2)) * COIN_RADIUS * 0.9);
  const shade = (v + 1) / 2;
  let color: RGB = mix(GOLD_LIGHT, GOLD_DARK, shade);

  if (d2 > 0.8) {
    color = mix(RIM_LIGHT, RIM_DARK, shade);
    if (d2 > 0.95) color = mix(color, [90, 56, 10], 0.5);
  } else if (heads && d2 < FACE_RADIUS * FACE_RADIUS) {
    const inner = Math.sqrt(d2) / FACE_RADIUS;
    const face = sample(avatar, u / FACE_RADIUS, v / FACE_RADIUS);
    color = mix(face, GOLD_LIGHT, inner * inner * 0.12);
  } else if (heads) {
    color = mix(GOLD_MID, GOLD_DARK, 0.35 + shade * 0.2);
  } else if (d2 > 0.52 && d2 < 0.6) {
    color = mix(color, GOLD_DARK, 0.35);
  }

  const glossU = (u + 0.34) / 0.52;
  const glossV = (v + 0.42) / 0.3;
  const gloss = glossU * glossU + glossV * glossV;
  if (gloss < 1 && d2 < 0.9) color = mix(color, [255, 250, 224], 0.18 * (1 - gloss));

  return { color, alpha };
}

function blend(frame: Float32Array, index: number, color: RGB, alpha: number): void {
  const a = clamp01(alpha);
  if (a <= 0) return;
  frame[index] = frame[index]! * (1 - a) + color[0] * a;
  frame[index + 1] = frame[index + 1]! * (1 - a) + color[1] * a;
  frame[index + 2] = frame[index + 2]! * (1 - a) + color[2] * a;
}

function drawCoin(
  frame: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  avatar: Image,
  heads: boolean,
  alpha: number,
): void {
  const left = Math.max(0, Math.floor(cx - rx - 2));
  const right = Math.min(width - 1, Math.ceil(cx + rx + 2));
  const top = Math.max(0, Math.floor(cy - ry - 2));
  const bottom = Math.min(height - 1, Math.ceil(cy + ry + 2));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const pixel = coinPixel((x - cx) / rx, (y - cy) / ry, avatar, heads);
      if (!pixel) continue;
      blend(frame, (y * width + x) * 3, pixel.color, pixel.alpha * alpha);
    }
  }
}

function background(width: number, height: number): Float32Array {
  const frame = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const color = mix(BG_TOP, BG_BOTTOM, y / (height - 1));
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      frame[i] = color[0];
      frame[i + 1] = color[1];
      frame[i + 2] = color[2];
    }
  }
  return frame;
}

function toRgba(frame: Float32Array): Uint8Array {
  const rgba = new Uint8Array((frame.length / 3) * 4);
  for (let i = 0; i < frame.length / 3; i++) {
    rgba[i * 4] = Math.round(frame[i * 3]!);
    rgba[i * 4 + 1] = Math.round(frame[i * 3 + 1]!);
    rgba[i * 4 + 2] = Math.round(frame[i * 3 + 2]!);
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function writePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const png = new PNG({ width, height });
  png.data = Buffer.from(rgba);
  return PNG.sync.write(png);
}

function renderStatic(avatar: Image, heads: boolean): Buffer {
  const rgba = new Uint8Array(COIN_SIZE * COIN_SIZE * 4);
  for (let y = 0; y < COIN_SIZE; y++) {
    for (let x = 0; x < COIN_SIZE; x++) {
      const pixel = coinPixel(
        (x - COIN_SIZE / 2 + 0.5) / (COIN_RADIUS + 1),
        (y - COIN_SIZE / 2 + 0.5) / (COIN_RADIUS + 1),
        avatar,
        heads,
      );
      const i = (y * COIN_SIZE + x) * 4;
      if (!pixel) continue;
      rgba[i] = Math.round(pixel.color[0]);
      rgba[i + 1] = Math.round(pixel.color[1]);
      rgba[i + 2] = Math.round(pixel.color[2]);
      rgba[i + 3] = Math.round(clamp01(pixel.alpha) * 255);
    }
  }
  return writePng(COIN_SIZE, COIN_SIZE, rgba);
}

function renderTossFrames(avatar: Image): Uint8Array[] {
  const frames: Uint8Array[] = [];
  for (let f = 0; f < TOSS_FRAMES; f++) {
    const t = f / (TOSS_FRAMES - 1);
    const frame = background(TOSS_WIDTH, TOSS_HEIGHT);
    const lift = Math.sin(Math.PI * t);
    const cy = TOSS_BASE_Y - TOSS_HEIGHT_PX * lift;

    const shadowScale = 1 - lift * 0.45;
    const shadowAlpha = 0.5 - lift * 0.28;
    for (let y = -8; y <= 8; y++) {
      for (let x = -44; x <= 44; x++) {
        const u = x / (44 * shadowScale);
        const v = y / (8 * shadowScale);
        if (u * u + v * v > 1) continue;
        const px = Math.round(TOSS_WIDTH / 2 + x);
        const py = Math.round(TOSS_BASE_Y + 40 + y);
        if (px < 0 || px >= TOSS_WIDTH || py < 0 || py >= TOSS_HEIGHT) continue;
        blend(frame, (py * TOSS_WIDTH + px) * 3, [6, 6, 8], shadowAlpha * 0.5);
      }
    }

    const theta = t * Math.PI * 3;
    const rx = Math.max(2.5, TOSS_COIN_RADIUS * Math.abs(Math.cos(theta)));
    const ry = TOSS_COIN_RADIUS;
    const heads = Math.cos(theta) >= 0;

    for (const tap of [-9, -3, 3, 9]) {
      drawCoin(frame, TOSS_WIDTH, TOSS_HEIGHT, TOSS_WIDTH / 2, cy + tap, rx, ry, avatar, heads, 0.32);
    }
    frames.push(toRgba(frame));
  }
  return frames;
}

async function main(): Promise<void> {
  const source = PNG.sync.read(await readFile(join(ASSETS, 'avatar.png')));
  const side = Math.min(source.width, source.height);
  const avatar: Image = {
    width: side,
    height: side,
    data: (() => {
      const out = new Uint8Array(side * side * 4);
      const ox = Math.floor((source.width - side) / 2);
      const oy = Math.floor((source.height - side) / 2);
      for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
          const src = ((y + oy) * source.width + (x + ox)) * 4;
          const dst = (y * side + x) * 4;
          out[dst] = source.data[src]!;
          out[dst + 1] = source.data[src + 1]!;
          out[dst + 2] = source.data[src + 2]!;
          out[dst + 3] = 255;
        }
      }
      return out;
    })(),
  };

  await mkdir(ASSETS, { recursive: true });
  await writeFile(join(ASSETS, 'heads.png'), renderStatic(avatar, true));
  await writeFile(join(ASSETS, 'tails.png'), renderStatic(avatar, false));

  const frames = renderTossFrames(avatar);
  const combined = new Uint8Array(TOSS_WIDTH * TOSS_HEIGHT * 4 * frames.length);
  frames.forEach((frame, i) => combined.set(frame, i * frame.length));
  const palette = gifenc.quantize(combined, 128, { format: 'rgb565' });

  const gif = gifenc.GIFEncoder();
  for (const frame of frames) {
    const index = gifenc.applyPalette(frame, palette, 'rgb565');
    gif.writeFrame(index, TOSS_WIDTH, TOSS_HEIGHT, { palette, delay: TOSS_DELAY_MS, repeat: 0 });
  }
  gif.finish();
  await writeFile(join(ASSETS, 'toss.gif'), gif.bytes());

  console.log(
    `wrote heads.png, tails.png and toss.gif (${TOSS_WIDTH}x${TOSS_HEIGHT}, ${frames.length} frames, ${gif.bytes().length} bytes)`,
  );
}

await main();

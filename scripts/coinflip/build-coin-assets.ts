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
const GOLD_DARK: RGB = [176, 116, 24];
const RIM_LIGHT: RGB = [255, 214, 120];
const RIM_DARK: RGB = [150, 94, 18];
const FACE_RADIUS = 0.78;
const RIM_INNER = 0.87;
const ENGRAVE: RGB = [196, 146, 52];
const ENGRAVE_DEEP: RGB = [124, 80, 18];

const TOSS_WIDTH = 112;
const TOSS_HEIGHT = 112;
const TOSS_FRAMES = 18;
const TOSS_DELAY_MS = 55;
const TOSS_COIN_RADIUS = 44;
const TOSS_THICKNESS = TOSS_COIN_RADIUS * 0.24;
const SUPERSAMPLE = 2;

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

let AVATAR: Image | null = null;

/** u, v in [-1, 1]; returns RGB sampled from the avatar. */
function sampleAvatar(u: number, v: number): RGB {
  const image = AVATAR!;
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

/** Avatar face crop, in normalized image coordinates. */
const FACE_CENTER_X = 0.53;
const FACE_CENTER_Y = 0.53;
const FACE_SPAN = 0.31;

function faceLuminance(u: number, v: number): number {
  const fu = FACE_CENTER_X + (u / FACE_RADIUS) * FACE_SPAN;
  const fv = FACE_CENTER_Y + (v / FACE_RADIUS) * FACE_SPAN;
  const rgb = sampleAvatar(fu * 2 - 1, fv * 2 - 1);
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
}

/** Stamps the avatar face into the gold: luminance sets the relief, edges become engraved lines. */
function faceColor(u: number, v: number): RGB {
  const tone = clamp01((faceLuminance(u, v) - 0.1) / 0.85);
  const base = mix(ENGRAVE, GOLD_LIGHT, Math.pow(tone, 1.3));
  const eps = 0.02;
  const gx = faceLuminance(u + eps, v) - faceLuminance(u - eps, v);
  const gy = faceLuminance(u, v + eps) - faceLuminance(u, v - eps);
  const edge = clamp01(Math.hypot(gx, gy) * 3.2);
  return mix(base, ENGRAVE_DEEP, edge);
}

function coinPixel(u: number, v: number, heads: boolean, edge = false): { color: RGB; alpha: number } | null {
  const r = Math.hypot(u, v);
  if (r > 1) return null;

  const alpha = clamp01((1 - r) * COIN_RADIUS);
  const shade = (v + 1) / 2;
  let color: RGB;

  if (edge) {
    color = mix([252, 224, 150], [196, 138, 46], shade);
    if (v > 0.78) color = mix(color, [160, 100, 24], 0.45);
    else if (v < -0.5) color = mix(color, [255, 240, 190], 0.4);
    color = mix(color, [205, 150, 60], Math.abs(u) * 0.25);
    return { color, alpha };
  }

  if (r > RIM_INNER) {
    color = mix(RIM_LIGHT, RIM_DARK, shade);
    if (r > 0.96) color = mix(color, [118, 72, 12], 0.55);
    else if (r < RIM_INNER + 0.025) color = mix(color, [255, 241, 194], 0.4);
  } else if (r > FACE_RADIUS) {
    color = mix(GOLD_LIGHT, GOLD_DARK, shade * 0.8);
  } else if (heads) {
    color = faceColor(u, v);
    const ring = Math.abs(r - (FACE_RADIUS - 0.02));
    if (ring < 0.012) color = mix(ENGRAVE, GOLD_DARK, 0.35);
    else if (ring < 0.03) color = mix(color, [255, 240, 195], 0.3);
  } else {
    color = mix(GOLD_LIGHT, GOLD_DARK, shade);
    if (r > 0.52 && r < 0.6) color = mix(color, GOLD_DARK, 0.35);
  }

  const glossU = (u + 0.34) / 0.52;
  const glossV = (v + 0.42) / 0.3;
  const gloss = glossU * glossU + glossV * glossV;
  if (gloss < 1 && r < 0.72) color = mix(color, [255, 250, 224], 0.18 * (1 - gloss));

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
function drawCoin(
  layer: Layer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  heads: boolean,
  edge = false,
): void {
  const left = Math.max(0, Math.floor(cx - rx - 2));
  const right = Math.min(layer.width - 1, Math.ceil(cx + rx + 2));
  const top = Math.max(0, Math.floor(cy - ry - 2));
  const bottom = Math.min(layer.height - 1, Math.ceil(cy + ry + 2));

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const pixel = coinPixel((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry, heads, edge);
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
    const cy = TOSS_HEIGHT / 2;
    const theta = t * Math.PI * 2 * 2;
    const cos = Math.cos(theta);
    const ry = TOSS_COIN_RADIUS * Math.max(0.05, Math.abs(cos));
    const heads = cos >= 0;
    const cx = TOSS_WIDTH / 2;
    const faceY = cy - TOSS_THICKNESS / 2;

    const layer = createLayer(TOSS_WIDTH * SUPERSAMPLE, TOSS_HEIGHT * SUPERSAMPLE);
    const steps = Math.max(1, Math.ceil(TOSS_THICKNESS * SUPERSAMPLE));
    for (let k = 0; k <= steps; k++) {
      drawCoin(
        layer,
        cx * SUPERSAMPLE,
        (faceY + (TOSS_THICKNESS * k) / steps) * SUPERSAMPLE,
        TOSS_COIN_RADIUS * SUPERSAMPLE,
        ry * SUPERSAMPLE,
        heads,
        true,
      );
    }
    if (Math.abs(cos) > 0.15) {
      drawCoin(
        layer,
        cx * SUPERSAMPLE,
        faceY * SUPERSAMPLE,
        TOSS_COIN_RADIUS * SUPERSAMPLE,
        ry * SUPERSAMPLE,
        heads,
        false,
      );
    }
    frames.push(downsample(layer, TOSS_WIDTH, TOSS_HEIGHT));
  }
  return frames;
}

async function main(): Promise<void> {
  const avatarPng = PNG.sync.read(await readFile(join(ASSETS, 'avatar.png')));
  AVATAR = { width: avatarPng.width, height: avatarPng.height, data: avatarPng.data };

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

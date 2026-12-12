import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { fitToCanvas } from '../../scripts/emoji/fit.js';

function canvas(size: number, box: { x: number; y: number; w: number; h: number }): Buffer {
  const img = new PNG({ width: size, height: size });
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const i = (y * size + x) * 4;
      img.data[i] = 200;
      img.data[i + 1] = 30;
      img.data[i + 2] = 40;
      img.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(img);
}

function inkBox(png: Buffer): { w: number; h: number; size: number } {
  const img = PNG.sync.read(png);
  let left = img.width;
  let top = img.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3]! === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { w: right - left + 1, h: bottom - top + 1, size: img.width };
}

describe('fitToCanvas', () => {
  it('grows small artwork until it touches the canvas edge', () => {
    const out = fitToCanvas(canvas(128, { x: 10, y: 10, w: 40, h: 40 }));
    const box = inkBox(out);
    expect(box.size).toBe(128);
    expect(box.w).toBeGreaterThanOrEqual(122);
    expect(box.h).toBeGreaterThanOrEqual(122);
  });

  it('upscales artwork rendered on a smaller canvas', () => {
    const out = fitToCanvas(canvas(72, { x: 4, y: 4, w: 60, h: 60 }));
    const box = inkBox(out);
    expect(box.size).toBe(128);
    expect(box.w).toBeGreaterThanOrEqual(118);
  });

  it('keeps the aspect ratio of tall artwork', () => {
    const box = inkBox(fitToCanvas(canvas(128, { x: 40, y: 20, w: 40, h: 80 })));
    expect(box.h).toBeGreaterThan(box.w);
    expect(box.h).toBeGreaterThanOrEqual(122);
  });

  it('leaves a fully transparent image alone', () => {
    const empty = new PNG({ width: 128, height: 128 });
    const out = fitToCanvas(PNG.sync.write(empty));
    expect(PNG.sync.read(out).width).toBe(128);
  });
});

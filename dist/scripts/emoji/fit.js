import { PNG } from 'pngjs';
/** Alpha above this counts as ink when measuring the artwork bounds. */ const INK_ALPHA = 8;
function inkBounds(img) {
    let left = img.width;
    let top = img.height;
    let right = -1;
    let bottom = -1;
    for(let y = 0; y < img.height; y++){
        for(let x = 0; x < img.width; x++){
            if (img.data[(y * img.width + x) * 4 + 3] <= INK_ALPHA) continue;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
    }
    return right < 0 ? null : {
        left,
        top,
        right,
        bottom
    };
}
function sample(img, x, y, channel) {
    const cx = Math.min(img.width - 1, Math.max(0, x));
    const cy = Math.min(img.height - 1, Math.max(0, y));
    return img.data[(cy * img.width + cx) * 4 + channel];
}
function bilinear(img, x, y, channel) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const top = sample(img, x0, y0, channel) * (1 - fx) + sample(img, x0 + 1, y0, channel) * fx;
    const bottom = sample(img, x0, y0 + 1, channel) * (1 - fx) + sample(img, x0 + 1, y0 + 1, channel) * fx;
    return top * (1 - fy) + bottom * fy;
}
/**
 * Scale the artwork up until it touches the canvas edge. Discord always draws inline
 * emoji at roughly the same size, so any transparent padding baked into the PNG is
 * pure loss: a card drawn at 40% of the canvas looks 2.5x smaller than one that fills it.
 */ export function fitToCanvas(png, size = 128, margin = 2) {
    const img = PNG.sync.read(png);
    const bounds = inkBounds(img);
    if (!bounds) return png;
    const inkW = bounds.right - bounds.left + 1;
    const inkH = bounds.bottom - bounds.top + 1;
    const limit = size - margin * 2;
    const scale = Math.min(limit / inkW, limit / inkH);
    if (!Number.isFinite(scale)) return png;
    const alreadyFitted = img.width === size && img.height === size && scale <= 1.02;
    if (alreadyFitted) return png;
    const outW = Math.min(limit, Math.round(inkW * scale));
    const outH = Math.min(limit, Math.round(inkH * scale));
    const offsetX = Math.round((size - outW) / 2);
    const offsetY = Math.round((size - outH) / 2);
    const out = new PNG({
        width: size,
        height: size
    });
    for(let y = 0; y < out.height; y++){
        for(let x = 0; x < out.width; x++){
            const idx = (y * out.width + x) * 4;
            const sx = bounds.left + (x - offsetX) / outW * inkW;
            const sy = bounds.top + (y - offsetY) / outH * inkH;
            const inside = x >= offsetX && x < offsetX + outW && y >= offsetY && y < offsetY + outH;
            if (!inside) {
                out.data[idx + 3] = 0;
                continue;
            }
            for(let c = 0; c < 4; c++){
                out.data[idx + c] = Math.max(0, Math.min(255, Math.round(bilinear(img, sx, sy, c))));
            }
        }
    }
    return PNG.sync.write(out);
}

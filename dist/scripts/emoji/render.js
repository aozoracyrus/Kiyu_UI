import { deflateSync } from 'node:zlib';
const CARD_ZOOM = 1.68;
const disc = (cx, cy, r)=>(x, y)=>(x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const ring = (cx, cy, r, thickness)=>(x, y)=>{
        const d = Math.hypot(x - cx, y - cy);
        return d <= r && d >= r - thickness;
    };
const ellipse = (cx, cy, rx, ry)=>(x, y)=>((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const box = (cx, cy, hw, hh, radius = 0)=>(x, y)=>{
        const dx = Math.abs(x - cx) - (hw - radius);
        const dy = Math.abs(y - cy) - (hh - radius);
        if (dx <= 0 || dy <= 0) return Math.abs(x - cx) <= hw && Math.abs(y - cy) <= hh;
        return dx * dx + dy * dy <= radius * radius;
    };
function triangle(a, b, c) {
    const sign = (p, q, r)=>(p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    return (x, y)=>{
        const p = [
            x,
            y
        ];
        const d1 = sign(p, a, b);
        const d2 = sign(p, b, c);
        const d3 = sign(p, c, a);
        const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
        const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
        return !(hasNeg && hasPos);
    };
}
const segment = (x1, y1, x2, y2, width)=>{
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    return (x, y)=>{
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
        const px = x1 + t * dx;
        const py = y1 + t * dy;
        return Math.hypot(x - px, y - py) <= width / 2;
    };
};
const union = (...ps)=>(x, y)=>ps.some((p)=>p(x, y));
const star = (points, outer, inner)=>(x, y)=>{
        const r = Math.hypot(x, y);
        if (r > outer) return false;
        const angle = Math.atan2(y, x) + Math.PI / 2;
        const step = Math.PI * 2 / points;
        const local = (angle % step + step) % step;
        const half = step / 2;
        const t = Math.abs(local - half) / half;
        const radius = inner + (outer - inner) * t;
        return r <= radius;
    };
const roundedBox = (hw, hh, radius)=>(x, y)=>{
        const dx = Math.abs(x) - (hw - radius);
        const dy = Math.abs(y) - (hh - radius);
        if (dx <= 0 || dy <= 0) return Math.abs(x) <= hw && Math.abs(y) <= hh;
        return dx * dx + dy * dy <= radius * radius;
    };
const FONT = {
    A: [
        '01110',
        '10001',
        '10001',
        '11111',
        '10001',
        '10001',
        '10001'
    ],
    '2': [
        '01110',
        '10001',
        '00001',
        '00010',
        '00100',
        '01000',
        '11111'
    ],
    '3': [
        '11111',
        '00010',
        '00100',
        '00010',
        '00001',
        '10001',
        '01110'
    ],
    '4': [
        '00010',
        '00110',
        '01010',
        '10010',
        '11111',
        '00010',
        '00010'
    ],
    '5': [
        '11111',
        '10000',
        '11110',
        '00001',
        '00001',
        '10001',
        '01110'
    ],
    '6': [
        '00110',
        '01000',
        '10000',
        '11110',
        '10001',
        '10001',
        '01110'
    ],
    '7': [
        '11111',
        '00001',
        '00010',
        '00100',
        '01000',
        '01000',
        '01000'
    ],
    '8': [
        '01110',
        '10001',
        '10001',
        '01110',
        '10001',
        '10001',
        '01110'
    ],
    '9': [
        '01110',
        '10001',
        '10001',
        '01111',
        '00001',
        '00010',
        '01100'
    ],
    '0': [
        '01110',
        '10001',
        '10001',
        '10001',
        '10001',
        '10001',
        '01110'
    ],
    '1': [
        '00100',
        '01100',
        '00100',
        '00100',
        '00100',
        '00100',
        '01110'
    ],
    J: [
        '00111',
        '00010',
        '00010',
        '00010',
        '00010',
        '10010',
        '01100'
    ],
    Q: [
        '01110',
        '10001',
        '10001',
        '10001',
        '10101',
        '10010',
        '01101'
    ],
    K: [
        '10001',
        '10010',
        '10100',
        '11000',
        '10100',
        '10010',
        '10001'
    ]
};
function glyph(ch, x0, y0, w, h) {
    const rows = FONT[ch];
    if (!rows) return ()=>false;
    return (x, y)=>{
        const gx = Math.floor((x - x0) / w * 5);
        const gy = Math.floor((y - y0) / h * 7);
        if (gx < 0 || gx > 4 || gy < 0 || gy > 6) return false;
        return rows[gy][gx] === '1';
    };
}
function rankMark(rank) {
    if (rank === '10') {
        return union(glyph('1', -0.3, -0.44, 0.1, 0.26), glyph('0', -0.19, -0.44, 0.1, 0.26));
    }
    return glyph(rank, -0.3, -0.44, 0.16, 0.26);
}
function suitPip(suit) {
    const scaled = (art, scale, dy)=>(x, y)=>art(x / scale, (y - dy) / scale);
    if (suit === 'heart') {
        return scaled(union(disc(-0.2, -0.16, 0.26), disc(0.2, -0.16, 0.26), triangle([
            -0.46,
            -0.05
        ], [
            0.46,
            -0.05
        ], [
            0,
            0.55
        ])), 0.62, 0.16);
    }
    if (suit === 'diamond') {
        return scaled((x, y)=>Math.abs(x) + Math.abs(y) <= 0.6, 0.64, 0.16);
    }
    if (suit === 'club') {
        return scaled(union(disc(0, -0.2, 0.24), disc(-0.26, 0.14, 0.24), disc(0.26, 0.14, 0.24), box(0, 0.4, 0.08, 0.2, 0.03)), 0.62, 0.16);
    }
    return scaled(union(disc(-0.2, 0.14, 0.26), disc(0.2, 0.14, 0.26), triangle([
        -0.46,
        0.03
    ], [
        0.46,
        0.03
    ], [
        0,
        -0.55
    ]), box(0, 0.4, 0.08, 0.2, 0.03)), 0.62, 0.16);
}
export function shapeArt(shape) {
    switch(shape){
        case 'coin':
            return {
                fg: ring(0, 0, 0.52, 0.1),
                accent: disc(0, 0, 0.36)
            };
        case 'gem':
            return {
                fg: (x, y)=>Math.abs(x) + Math.abs(y) <= 0.6,
                accent: (x, y)=>y < -0.08 && Math.abs(x) + Math.abs(y) <= 0.6
            };
        case 'star':
            return {
                fg: star(5, 0.6, 0.26)
            };
        case 'heart':
            return {
                fg: union(disc(-0.2, -0.16, 0.26), disc(0.2, -0.16, 0.26), triangle([
                    -0.46,
                    -0.05
                ], [
                    0.46,
                    -0.05
                ], [
                    0,
                    0.55
                ]))
            };
        case 'spade':
            return {
                fg: union(disc(-0.2, 0.14, 0.26), disc(0.2, 0.14, 0.26), triangle([
                    -0.46,
                    0.03
                ], [
                    0.46,
                    0.03
                ], [
                    0,
                    -0.55
                ]), box(0, 0.4, 0.08, 0.2, 0.03))
            };
        case 'club':
            return {
                fg: union(disc(0, -0.2, 0.24), disc(-0.26, 0.14, 0.24), disc(0.26, 0.14, 0.24), box(0, 0.4, 0.08, 0.2, 0.03))
            };
        case 'card':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: (x, y)=>Math.abs(x) <= 0.26 && Math.abs(y) <= 0.38
            };
        case 'card_back':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: (x, y)=>Math.abs(x) + Math.abs(y) <= 0.24
            };
        case 'dice':
            return {
                fg: roundedBox(0.46, 0.46, 0.14),
                accent: union(disc(-0.22, -0.22, 0.07), disc(0, 0, 0.07), disc(0.22, 0.22, 0.07), disc(0.22, -0.22, 0.07), disc(-0.22, 0.22, 0.07))
            };
        case 'bars':
            return {
                fg: union(box(-0.34, 0.1, 0.12, 0.34, 0.05), box(0, -0.02, 0.12, 0.46, 0.05), box(0.34, 0.18, 0.12, 0.26, 0.05))
            };
        case 'check':
            return {
                fg: union(segment(-0.42, 0.02, -0.1, 0.36, 0.2), segment(-0.1, 0.36, 0.46, -0.32, 0.2))
            };
        case 'cross':
            return {
                fg: union(segment(-0.36, -0.36, 0.36, 0.36, 0.18), segment(0.36, -0.36, -0.36, 0.36, 0.18))
            };
        case 'lock':
            return {
                fg: union(ring(0, -0.18, 0.3, 0.12), box(0, 0.2, 0.44, 0.34, 0.1)),
                accent: disc(0, 0.16, 0.09)
            };
        case 'hourglass':
            return {
                fg: union(triangle([
                    -0.38,
                    -0.46
                ], [
                    0.38,
                    -0.46
                ], [
                    0,
                    0
                ]), triangle([
                    -0.38,
                    0.46
                ], [
                    0.38,
                    0.46
                ], [
                    0,
                    0
                ]), box(0, -0.48, 0.44, 0.05, 0.02), box(0, 0.48, 0.44, 0.05, 0.02))
            };
        case 'robot':
            return {
                fg: union(box(0, 0.04, 0.44, 0.38, 0.12), box(0, -0.46, 0.05, 0.12, 0.02), disc(0, -0.6, 0.07)),
                accent: union(disc(-0.18, 0, 0.09), disc(0.18, 0, 0.09), box(0, 0.24, 0.16, 0.04, 0.02))
            };
        case 'trophy':
            return {
                fg: union(triangle([
                    -0.42,
                    -0.46
                ], [
                    0.42,
                    -0.46
                ], [
                    0,
                    0.1
                ]), box(0, 0.24, 0.07, 0.2, 0.02), box(0, 0.46, 0.3, 0.07, 0.03), ring(-0.42, -0.3, 0.16, 0.07), ring(0.42, -0.3, 0.16, 0.07))
            };
        case 'medal':
            return {
                fg: union(triangle([
                    -0.3,
                    -0.62
                ], [
                    -0.02,
                    -0.62
                ], [
                    -0.14,
                    -0.06
                ]), triangle([
                    0.3,
                    -0.62
                ], [
                    0.02,
                    -0.62
                ], [
                    0.14,
                    -0.06
                ]), disc(0, 0.18, 0.36)),
                accent: star(5, 0.22, 0.09)
            };
        case 'bag':
            return {
                fg: union((x, y)=>Math.abs(x) <= 0.5 && y >= -0.1 && y <= 0.55 && Math.abs(x) <= 0.5 - (y - 0.55) * 0.2, ring(0, -0.2, 0.26, 0.1)),
                accent: box(0, -0.08, 0.5, 0.06, 0.02)
            };
        case 'burst':
            return {
                fg: star(8, 0.62, 0.3)
            };
        case 'battery':
            return {
                fg: union(box(0, 0, 0.5, 0.32, 0.08), box(0.56, 0, 0.06, 0.14, 0.02)),
                accent: union(box(-0.2, 0, 0.1, 0.16, 0.02), box(0.1, 0, 0.1, 0.16, 0.02))
            };
        case 'hammer':
            return {
                fg: union(segment(-0.3, 0.5, 0.2, -0.1, 0.16), box(0.26, -0.3, 0.32, 0.16, 0.05))
            };
        case 'scissors':
            return {
                fg: union(segment(-0.3, -0.5, 0.3, 0.5, 0.12), segment(0.3, -0.5, -0.3, 0.5, 0.12)),
                accent: union(ring(-0.3, -0.52, 0.14, 0.07), ring(0.3, -0.52, 0.14, 0.07))
            };
        case 'slot':
            return {
                fg: union(roundedBox(0.56, 0.4, 0.12), box(0.62, -0.1, 0.05, 0.3, 0.02), disc(0.62, -0.44, 0.07)),
                accent: union(disc(-0.3, 0, 0.16), disc(0, 0, 0.16), disc(0.3, 0, 0.16))
            };
        case 'cherry':
            return {
                fg: union(disc(-0.22, 0.26, 0.22), disc(0.24, 0.32, 0.2), segment(-0.2, 0.06, 0.05, -0.5, 0.05), segment(0.24, 0.12, 0.05, -0.5, 0.05))
            };
        case 'lemon':
            return {
                fg: (x, y)=>ellipse(0, 0, 0.56, 0.36)(x * 0.8 + y * 0.6, y * 0.8 - x * 0.6)
            };
        case 'orange':
            return {
                fg: disc(0, 0, 0.5),
                accent: union(segment(0, 0, 0, -0.5, 0.04), segment(0, 0, 0.42, -0.27, 0.04), segment(0, 0, -0.42, -0.27, 0.04))
            };
        case 'watermelon':
            return {
                fg: (x, y)=>y >= 0 && Math.hypot(x, y) <= 0.56,
                accent: (x, y)=>y >= 0 && Math.hypot(x, y) <= 0.56 && Math.hypot(x, y) >= 0.46
            };
        case 'bell':
            return {
                fg: union((x, y)=>y >= -0.5 && y <= 0.28 && Math.abs(x) <= 0.1 + (y + 0.5) * 0.55, box(0, 0.34, 0.4, 0.07, 0.03), disc(0, 0.5, 0.09))
            };
        case 'seven':
            return {
                fg: union(segment(-0.34, -0.4, 0.34, -0.4, 0.18), segment(0.34, -0.4, -0.06, 0.46, 0.18))
            };
        case 'square':
            return {
                fg: roundedBox(0.46, 0.46, 0.08)
            };
        case 'triangle':
            return {
                fg: triangle([
                    -0.5,
                    0.42
                ], [
                    0.5,
                    0.42
                ], [
                    0,
                    -0.48
                ])
            };
        case 'wrench':
            return {
                fg: union(segment(-0.3, 0.3, 0.24, -0.24, 0.16), ring(-0.38, 0.38, 0.22, 0.1), ring(0.3, -0.3, 0.22, 0.1))
            };
        case 'joker':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: star(5, 0.24, 0.1)
            };
        case 'coin_face':
            return {
                fg: union(ring(0, 0, 0.52, 0.1), disc(0, 0, 0.34)),
                accent: union(disc(-0.12, -0.08, 0.05), disc(0.12, -0.08, 0.05), segment(-0.12, 0.08, 0.12, 0.08, 0.05))
            };
        case 'coin_star':
            return {
                fg: union(ring(0, 0, 0.52, 0.1), disc(0, 0, 0.34)),
                accent: star(5, 0.2, 0.08)
            };
        case 'cards':
            {
                const at = (dx, angle)=>{
                    const c = Math.cos(angle);
                    const s = Math.sin(angle);
                    return (x, y)=>{
                        const rx = (x - dx) * c + y * s;
                        const ry = -(x - dx) * s + y * c;
                        return roundedBox(0.2, 0.32, 0.05)(rx, ry);
                    };
                };
                return {
                    fg: union(at(-0.24, -0.3), at(0.24, 0.3), at(0, 0)),
                    accent: at(0, 0)
                };
            }
        case 'card_a':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: union(disc(-0.09, 0.02, 0.1), disc(0.09, 0.02, 0.1), triangle([
                    -0.18,
                    -0.03
                ], [
                    0.18,
                    -0.03
                ], [
                    0,
                    0.2
                ]), box(0, 0.15, 0.035, 0.07, 0.01))
            };
        case 'card_k':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: union(box(0, 0.12, 0.2, 0.07, 0.02), triangle([
                    -0.2,
                    0.06
                ], [
                    -0.06,
                    0.06
                ], [
                    -0.13,
                    -0.12
                ]), triangle([
                    -0.06,
                    0.06
                ], [
                    0.06,
                    0.06
                ], [
                    0,
                    -0.16
                ]), triangle([
                    0.06,
                    0.06
                ], [
                    0.2,
                    0.06
                ], [
                    0.13,
                    -0.12
                ]))
            };
        case 'card_q':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: ring(0, 0.02, 0.16, 0.05)
            };
        case 'card_j':
            return {
                fg: roundedBox(0.36, 0.5, 0.1),
                accent: star(5, 0.18, 0.08)
            };
        case 'card_ten':
            {
                const dots = [];
                for (const y of [
                    -0.26,
                    -0.13,
                    0,
                    0.13,
                    0.26
                ]){
                    dots.push(disc(-0.13, y, 0.045), disc(0.13, y, 0.045));
                }
                return {
                    fg: roundedBox(0.36, 0.5, 0.1),
                    accent: union(...dots)
                };
            }
        case 'gift':
            return {
                fg: roundedBox(0.44, 0.4, 0.06),
                accent: union(box(0, 0, 0.09, 0.4), box(0, -0.05, 0.44, 0.07), ring(-0.16, -0.48, 0.14, 0.07), ring(0.16, -0.48, 0.14, 0.07))
            };
        case 'face':
            return {
                fg: disc(0, 0.08, 0.44),
                accent: union(disc(-0.15, 0, 0.05), disc(0.15, 0, 0.05), triangle([
                    -0.42,
                    -0.24
                ], [
                    0.42,
                    -0.24
                ], [
                    0,
                    -0.62
                ]))
            };
        case 'clover':
            return {
                fg: union(disc(-0.2, -0.2, 0.22), disc(0.2, -0.2, 0.22), disc(0, 0.2, 0.22), segment(0.1, 0.28, 0.34, 0.66, 0.09))
            };
        case 'balloon':
            return {
                fg: union((x, y)=>(x / 0.4) ** 2 + ((y + 0.16) / 0.5) ** 2 <= 1 && y < 0.36, triangle([
                    -0.1,
                    0.36
                ], [
                    0.1,
                    0.36
                ], [
                    0,
                    0.5
                ])),
                accent: segment(0, 0.5, 0.08, 0.86, 0.04)
            };
        case 'ticket':
            return {
                fg: roundedBox(0.52, 0.32, 0.08),
                accent: union(disc(-0.52, 0, 0.1), disc(0.52, 0, 0.1), segment(-0.12, -0.3, -0.12, 0.3, 0.05))
            };
        case 'hands':
            return {
                fg: union(roundedBox(0.34, 0.26, 0.1), segment(-0.1, -0.1, -0.34, -0.42, 0.12), segment(0.1, -0.1, 0.34, -0.42, 0.12))
            };
        case 'sparkles':
            return {
                fg: star(4, 0.46, 0.14),
                accent: star(4, 0.18, 0.06)
            };
        case 'crown':
            return {
                fg: union(box(0, 0.3, 0.46, 0.14, 0.04), triangle([
                    -0.46,
                    0.2
                ], [
                    -0.1,
                    0.2
                ], [
                    -0.28,
                    -0.48
                ]), triangle([
                    -0.14,
                    0.2
                ], [
                    0.14,
                    0.2
                ], [
                    0,
                    -0.2
                ]), triangle([
                    0.1,
                    0.2
                ], [
                    0.46,
                    0.2
                ], [
                    0.28,
                    -0.48
                ])),
                accent: union(disc(-0.28, -0.5, 0.05), disc(0, -0.24, 0.05), disc(0.28, -0.5, 0.05))
            };
        default:
            {
                if (shape.startsWith('card:')) {
                    const [, suit = 'spade', rank = 'A'] = shape.split(':');
                    // Discord draws emoji at ~32px, so the card must fill the canvas to stay readable.
                    const zoom = (art)=>(x, y)=>art(x / CARD_ZOOM, y / CARD_ZOOM);
                    return {
                        fg: zoom(roundedBox(0.42, 0.58, 0.1)),
                        accent: zoom(union(rankMark(rank), suitPip(suit)))
                    };
                }
                return {
                    fg: roundedBox(0.46, 0.46, 0.12)
                };
            }
    }
}
function clamp255(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
}
export function renderEmojiPng(spec, size = 128) {
    const art = shapeArt(spec.shape);
    const out = Buffer.alloc(size * size * 4);
    const ss = 3;
    for(let py = 0; py < size; py++){
        for(let px = 0; px < size; px++){
            let r = 0;
            let g = 0;
            let b = 0;
            let covered = 0;
            for(let sy = 0; sy < ss; sy++){
                for(let sx = 0; sx < ss; sx++){
                    const x = (px + (sx + 0.5) / ss) / size * 2 - 1;
                    const y = (py + (sy + 0.5) / ss) / size * 2 - 1;
                    if (art.accent?.(x, y)) {
                        r += spec.accent[0];
                        g += spec.accent[1];
                        b += spec.accent[2];
                        covered += 1;
                    } else if (art.fg(x, y)) {
                        r += spec.fg[0];
                        g += spec.fg[1];
                        b += spec.fg[2];
                        covered += 1;
                    }
                }
            }
            const idx = (py * size + px) * 4;
            if (covered === 0) {
                out[idx + 3] = 0;
                continue;
            }
            out[idx] = clamp255(r / covered);
            out[idx + 1] = clamp255(g / covered);
            out[idx + 2] = clamp255(b / covered);
            out[idx + 3] = clamp255(covered / (ss * ss) * 255);
        }
    }
    return encodePng(size, size, out);
}
const crcTable = (()=>{
    const table = new Uint32Array(256);
    for(let n = 0; n < 256; n++){
        let c = n;
        for(let k = 0; k < 8; k++)c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();
function crc32(buf) {
    let c = 0xffffffff;
    for (const byte of buf)c = (crcTable[(c ^ byte) & 0xff] ?? 0) ^ c >>> 8;
    return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([
        typeBuf,
        data
    ])), 0);
    return Buffer.concat([
        length,
        typeBuf,
        data,
        crc
    ]);
}
export function encodePng(width, height, rgba) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);
    for(let y = 0; y < height; y++){
        raw[y * (stride + 1)] = 0;
        rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
    }
    return Buffer.concat([
        Buffer.from([
            137,
            80,
            78,
            71,
            13,
            10,
            26,
            10
        ]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw, {
            level: 9
        })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

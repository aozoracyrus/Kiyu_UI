/** OwO stops the reels 1 → 3 → 2, so the middle reel lands last. */ export const STOP_ORDER = [
    0,
    2,
    1
];
/** Cosmetic frames; the outcome is already fixed by `playSlots`. */ export function stopFrames(result) {
    const frames = [
        [
            null,
            null,
            null
        ]
    ];
    for(let step = 1; step < STOP_ORDER.length; step++){
        const stopped = new Set(STOP_ORDER.slice(0, step));
        frames.push(result.map((id, reel)=>stopped.has(reel) ? id : null));
    }
    return frames;
}

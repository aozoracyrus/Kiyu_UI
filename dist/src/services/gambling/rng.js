import { randomBytes, randomInt } from 'node:crypto';
/** Cryptographically secure RNG — the only RNG allowed for real money outcomes. */ export const cryptoRng = {
    int (min, max) {
        if (max < min) throw new Error('invalid rng range');
        return randomInt(min, max + 1);
    },
    float () {
        // 48 bits of entropy mapped into [0, 1)
        return randomBytes(6).readUIntBE(0, 6) / 2 ** 48;
    },
    shuffle (items) {
        const arr = [
            ...items
        ];
        for(let i = arr.length - 1; i > 0; i--){
            const j = randomInt(0, i + 1);
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }
};
/** Deterministic mulberry32 RNG for tests and Monte-Carlo simulations only. */ export function seededRng(seed) {
    let state = seed >>> 0;
    const next = ()=>{
        state = state + 0x6d2b79f5 >>> 0;
        let t = state;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    return {
        float: next,
        int (min, max) {
            return min + Math.floor(next() * (max - min + 1));
        },
        shuffle (items) {
            const arr = [
                ...items
            ];
            for(let i = arr.length - 1; i > 0; i--){
                const j = Math.floor(next() * (i + 1));
                const tmp = arr[i];
                arr[i] = arr[j];
                arr[j] = tmp;
            }
            return arr;
        }
    };
}

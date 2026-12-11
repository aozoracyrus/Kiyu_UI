/** Win multiplier slightly under 2x → ~5% house edge (RTP ≈ 0.95). */ export const COINFLIP_WIN_MULTIPLIER = 1.9;
export function flipCoin(pick, bet, rng) {
    const side = rng.int(0, 1) === 0 ? 'heads' : 'tails';
    const won = side === pick;
    const payout = won ? Math.floor(bet * COINFLIP_WIN_MULTIPLIER) : 0;
    return {
        side,
        pick,
        won,
        payout,
        net: payout - bet
    };
}

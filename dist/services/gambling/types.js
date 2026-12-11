export function toResult(game, bet, payout, detail) {
    return {
        game,
        bet,
        payout,
        net: payout - bet,
        detail
    };
}

const SUITS = [
    'spade',
    'heart',
    'diamond',
    'club'
];
const RANKS = [
    'A',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    '10',
    'J',
    'Q',
    'K'
];
export function createDeck(rng) {
    const deck = [];
    for (const suit of SUITS)for (const rank of RANKS)deck.push({
        rank,
        suit
    });
    return rng.shuffle(deck);
}
function rankValue(rank) {
    if (rank === 'A') return 11;
    if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
    return Number(rank);
}
export function handValue(cards) {
    let total = 0;
    let aces = 0;
    for (const card of cards){
        if (card.rank === 'A') aces += 1;
        else total += rankValue(card.rank);
    }
    total += aces * 11;
    while(total > 21 && aces > 0){
        total -= 10;
        aces -= 1;
    }
    return {
        total,
        soft: aces > 0 && total <= 21
    };
}
export function isBlackjack(cards) {
    return cards.length === 2 && handValue(cards).total === 21;
}
/** Dealer hits below 17 and stands on all 17s, including soft 17. */ export function dealerShouldHit(cards) {
    return handValue(cards).total < 17;
}
/** Settle a completed round. `stake` is the true escrow (doubled stakes included). */ export function settle(stake, player, dealer) {
    const playerTotal = handValue(player).total;
    const dealerTotal = handValue(dealer).total;
    const playerBJ = isBlackjack(player);
    const dealerBJ = isBlackjack(dealer);
    if (playerBJ && dealerBJ) return {
        outcome: 'push',
        payout: stake,
        net: 0
    };
    if (playerBJ) {
        const bonus = Math.floor(stake * 1.5);
        return {
            outcome: 'blackjack',
            payout: stake + bonus,
            net: bonus
        };
    }
    if (dealerBJ) return {
        outcome: 'loss',
        payout: 0,
        net: -stake
    };
    if (playerTotal > 21) return {
        outcome: 'bust',
        payout: 0,
        net: -stake
    };
    if (dealerTotal > 21) return {
        outcome: 'dealer-bust',
        payout: stake * 2,
        net: stake
    };
    if (playerTotal > dealerTotal) return {
        outcome: 'win',
        payout: stake * 2,
        net: stake
    };
    if (playerTotal === dealerTotal) return {
        outcome: 'push',
        payout: stake,
        net: 0
    };
    return {
        outcome: 'loss',
        payout: 0,
        net: -stake
    };
}

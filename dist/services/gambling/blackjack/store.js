export class BlackjackStore {
    games = new Map();
    seq = 0;
    create(input) {
        this.seq += 1;
        const id = `${Date.now().toString(36)}${this.seq.toString(36)}`;
        const game = {
            ...input,
            id,
            status: 'awaiting',
            createdAt: Date.now(),
            timeoutAt: Date.now()
        };
        this.games.set(id, game);
        return game;
    }
    get(id) {
        return this.games.get(id);
    }
    delete(id) {
        this.games.delete(id);
    }
    /** Drop stale finished games so the map cannot grow forever. */ prune(now = Date.now()) {
        for (const [id, game] of this.games){
            if (game.status === 'settled' || now - game.createdAt > 10 * 60_000) this.games.delete(id);
        }
    }
}
export const blackjackStore = new BlackjackStore();

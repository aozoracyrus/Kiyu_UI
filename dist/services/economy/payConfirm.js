const TTL_MS = 30_000;
export class PayStore {
    pending = new Map();
    seq = 0;
    create(input) {
        this.seq += 1;
        const entry = {
            ...input,
            id: `${Date.now().toString(36)}${this.seq.toString(36)}`,
            createdAt: Date.now()
        };
        this.pending.set(entry.id, entry);
        return entry;
    }
    get(id, now = Date.now()) {
        const entry = this.pending.get(id);
        if (!entry) return undefined;
        if (now - entry.createdAt > TTL_MS) {
            this.pending.delete(id);
            return undefined;
        }
        return entry;
    }
    /** One-shot consumption: the second click of the same button finds nothing. */ take(id, now = Date.now()) {
        const entry = this.get(id, now);
        if (entry) this.pending.delete(id);
        return entry;
    }
    prune(now = Date.now()) {
        for (const [id, entry] of this.pending){
            if (now - entry.createdAt > TTL_MS) this.pending.delete(id);
        }
    }
}
export const payStore = new PayStore();

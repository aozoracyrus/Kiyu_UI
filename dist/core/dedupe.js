/** Bounded LRU set of recently processed message ids (gateway replay safety). */ export class DedupeCache {
    limit;
    order = [];
    set = new Set();
    constructor(limit = 5000){
        this.limit = limit;
    }
    /** Returns true when the id was already seen. */ seen(id) {
        if (this.set.has(id)) return true;
        this.set.add(id);
        this.order.push(id);
        if (this.order.length > this.limit) {
            const oldest = this.order.shift();
            if (oldest) this.set.delete(oldest);
        }
        return false;
    }
}

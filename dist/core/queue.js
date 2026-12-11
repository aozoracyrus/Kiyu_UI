/** Serializes async tasks per key (e.g. one channel's AI replies). */ export class KeyedQueue {
    tails = new Map();
    run(key, task) {
        const previous = this.tails.get(key) ?? Promise.resolve();
        const result = previous.then(task, task);
        const guard = result.then(()=>undefined, ()=>undefined);
        this.tails.set(key, guard);
        void guard.then(()=>{
            if (this.tails.get(key) === guard) this.tails.delete(key);
        });
        return result;
    }
}

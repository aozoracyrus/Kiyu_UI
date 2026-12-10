/** Serializes async tasks per key (e.g. one channel's AI replies). */
export class KeyedQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const result = previous.then(task, task);
    const guard = result.then(
      () => undefined,
      () => undefined,
    );
    this.tails.set(key, guard);
    void guard.then(() => {
      if (this.tails.get(key) === guard) this.tails.delete(key);
    });
    return result;
  }
}

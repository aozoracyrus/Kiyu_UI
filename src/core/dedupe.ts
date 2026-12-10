/** Bounded LRU set of recently processed message ids (gateway replay safety). */
export class DedupeCache {
  private readonly order: string[] = [];
  private readonly set = new Set<string>();

  constructor(private readonly limit = 5000) {}

  /** Returns true when the id was already seen. */
  seen(id: string): boolean {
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

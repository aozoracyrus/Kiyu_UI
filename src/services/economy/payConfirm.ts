export interface PendingPay {
  id: string;
  guildId: string;
  userId: string;
  targetId: string;
  amount: number;
  createdAt: number;
}

const TTL_MS = 30_000;

export class PayStore {
  private readonly pending = new Map<string, PendingPay>();
  private seq = 0;

  create(input: Omit<PendingPay, 'id' | 'createdAt'>): PendingPay {
    this.seq += 1;
    const entry: PendingPay = {
      ...input,
      id: `${Date.now().toString(36)}${this.seq.toString(36)}`,
      createdAt: Date.now(),
    };
    this.pending.set(entry.id, entry);
    return entry;
  }

  get(id: string, now = Date.now()): PendingPay | undefined {
    const entry = this.pending.get(id);
    if (!entry) return undefined;
    if (now - entry.createdAt > TTL_MS) {
      this.pending.delete(id);
      return undefined;
    }
    return entry;
  }

  /** One-shot consumption: the second click of the same button finds nothing. */
  take(id: string, now = Date.now()): PendingPay | undefined {
    const entry = this.get(id, now);
    if (entry) this.pending.delete(id);
    return entry;
  }

  prune(now = Date.now()): void {
    for (const [id, entry] of this.pending) {
      if (now - entry.createdAt > TTL_MS) this.pending.delete(id);
    }
  }
}

export const payStore = new PayStore();

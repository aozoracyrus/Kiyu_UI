/**
 * In-memory cooldown buckets keyed by `userId:command`.
 * Returns remaining seconds when still cooling down, 0 when the action is allowed.
 */
export class CooldownManager {
  private readonly buckets = new Map<string, number>();

  hit(userId: string, command: string, cooldownSeconds: number, now = Date.now()): number {
    if (cooldownSeconds <= 0) return 0;
    const key = `${userId}:${command}`;
    const expiresAt = this.buckets.get(key) ?? 0;
    if (expiresAt > now) return Math.ceil((expiresAt - now) / 1000);
    this.buckets.set(key, now + cooldownSeconds * 1000);
    return 0;
  }

  /** Drop a bucket so a failed action does not punish the user with a cooldown. */
  clear(userId: string, command: string): void {
    this.buckets.delete(`${userId}:${command}`);
  }

  prune(now = Date.now()): void {
    for (const [key, expiresAt] of this.buckets) {
      if (expiresAt <= now) this.buckets.delete(key);
    }
  }
}

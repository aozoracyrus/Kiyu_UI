import { credit } from '../../db/repositories/economyRepo.js';
import type { GuildConfigShape } from '../../config/defaults.js';
import { cryptoRng, type Rng } from '../gambling/rng.js';
import { logger } from '../../core/logger.js';

export interface Drop {
  id: string;
  guildId: string;
  channelId: string;
  amount: number;
  claimed: boolean;
  expiresAt: number;
}

export type ClaimOutcome =
  | { ok: true; amount: number }
  | { ok: false; reason: 'late' | 'expired' | 'missing' };

const DROP_TTL_MS = 60_000;

export class DropService {
  private readonly drops = new Map<string, Drop>();
  private readonly channelLastSpawn = new Map<string, number>();
  private seq = 0;

  /**
   * Roll for a chat drop. Returns a drop to spawn, or null.
   * `excludeChannelIds` keeps the AI channel clean (constant exclusion, not config).
   */
  maybeSpawn(
    guildId: string,
    channelId: string,
    contentLength: number,
    cfg: GuildConfigShape['economy']['drops'],
    excludeChannelIds: readonly string[] = [],
    rng: Rng = cryptoRng,
    now = Date.now(),
  ): Drop | null {
    if (!cfg.enabled) return null;
    if (contentLength < 5) return null;
    if (excludeChannelIds.includes(channelId)) return null;

    const last = this.channelLastSpawn.get(channelId) ?? 0;
    if (now - last < cfg.channelCooldownSeconds * 1000) return null;

    const roll = rng.float() * 100;
    if (roll >= cfg.chancePercent) return null;

    const amount = rng.int(cfg.minAmount, cfg.maxAmount);
    this.seq += 1;
    const drop: Drop = {
      id: `${now.toString(36)}${this.seq.toString(36)}`,
      guildId,
      channelId,
      amount,
      claimed: false,
      expiresAt: now + DROP_TTL_MS,
    };
    this.drops.set(drop.id, drop);
    this.channelLastSpawn.set(channelId, now);
    return drop;
  }

  get(id: string): Drop | undefined {
    return this.drops.get(id);
  }

  /**
   * First-click-wins claim. The `claimed` flag is set synchronously before any await,
   * so concurrent clicks can never double-credit.
   */
  async claim(id: string, userId: string, now = Date.now()): Promise<ClaimOutcome> {
    const drop = this.drops.get(id);
    if (!drop) return { ok: false, reason: 'missing' };
    if (drop.expiresAt <= now) {
      this.drops.delete(id);
      return { ok: false, reason: 'expired' };
    }
    if (drop.claimed) return { ok: false, reason: 'late' };

    drop.claimed = true;
    try {
      await credit(drop.guildId, userId, drop.amount, {});
      return { ok: true, amount: drop.amount };
    } catch (err) {
      drop.claimed = false;
      logger.error({ err, dropId: id }, 'drop claim credit failed');
      return { ok: false, reason: 'missing' };
    }
  }

  markExpired(id: string): void {
    this.drops.delete(id);
  }

  prune(now = Date.now()): void {
    for (const [id, drop] of this.drops) {
      if (drop.expiresAt <= now) this.drops.delete(id);
    }
  }
}

export const dropService = new DropService();

import { credit } from '../../db/repositories/economyRepo.js';
import { cryptoRng } from '../gambling/rng.js';
import { logger } from '../../core/logger.js';
const DROP_TTL_MS = 60_000;
export class DropService {
    drops = new Map();
    channelLastSpawn = new Map();
    seq = 0;
    /**
   * Roll for a chat drop. Returns a drop to spawn, or null.
   * `excludeChannelIds` keeps the AI channel clean (constant exclusion, not config).
   */ maybeSpawn(guildId, channelId, contentLength, cfg, excludeChannelIds = [], rng = cryptoRng, now = Date.now()) {
        if (!cfg.enabled) return null;
        if (contentLength < 5) return null;
        if (excludeChannelIds.includes(channelId)) return null;
        const last = this.channelLastSpawn.get(channelId) ?? 0;
        if (now - last < cfg.channelCooldownSeconds * 1000) return null;
        const roll = rng.float() * 100;
        if (roll >= cfg.chancePercent) return null;
        const amount = rng.int(cfg.minAmount, cfg.maxAmount);
        this.seq += 1;
        const drop = {
            id: `${now.toString(36)}${this.seq.toString(36)}`,
            guildId,
            channelId,
            amount,
            claimed: false,
            expiresAt: now + DROP_TTL_MS
        };
        this.drops.set(drop.id, drop);
        this.channelLastSpawn.set(channelId, now);
        return drop;
    }
    get(id) {
        return this.drops.get(id);
    }
    /**
   * First-click-wins claim. The `claimed` flag is set synchronously before any await,
   * so concurrent clicks can never double-credit.
   */ async claim(id, userId, now = Date.now()) {
        const drop = this.drops.get(id);
        if (!drop) return {
            ok: false,
            reason: 'missing'
        };
        if (drop.expiresAt <= now) {
            this.drops.delete(id);
            return {
                ok: false,
                reason: 'expired'
            };
        }
        if (drop.claimed) return {
            ok: false,
            reason: 'late'
        };
        drop.claimed = true;
        try {
            await credit(drop.guildId, userId, drop.amount, {});
            return {
                ok: true,
                amount: drop.amount
            };
        } catch (err) {
            drop.claimed = false;
            logger.error({
                err,
                dropId: id
            }, 'drop claim credit failed');
            return {
                ok: false,
                reason: 'missing'
            };
        }
    }
    markExpired(id) {
        this.drops.delete(id);
    }
    prune(now = Date.now()) {
        for (const [id, drop] of this.drops){
            if (drop.expiresAt <= now) this.drops.delete(id);
        }
    }
}
export const dropService = new DropService();

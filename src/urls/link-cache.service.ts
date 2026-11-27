import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';

export interface CachedLink {
  id: number;
  url: string;
  /** Epoch em milissegundos. */
  expiresAt: number;
}

const KEY_PREFIX = 'link:';
const MISSING = '__missing__';
export const MAX_TTL_SECONDS = 60 * 60;
export const MISSING_TTL_SECONDS = 60;

/**
 * Cache-aside do redirecionamento no Redis.
 * - acerto: devolve o link sem tocar no Postgres;
 * - cache negativo: código inexistente fica marcado por 60 s (protege o banco de varreduras);
 * - qualquer falha do Redis vira "não está no cache": o redirecionamento continua pelo banco.
 */
@Injectable()
export class LinkCacheService {
  private readonly logger = new Logger(LinkCacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /** undefined = não está no cache; null = sabidamente inexistente. */
  async get(code: string): Promise<CachedLink | null | undefined> {
    try {
      const raw = await this.redis.get(KEY_PREFIX + code);
      if (raw === null) return undefined;
      if (raw === MISSING) return null;
      return JSON.parse(raw) as CachedLink;
    } catch (error) {
      this.logger.warn(`Cache read failed for ${code}: ${String(error)}`);
      return undefined;
    }
  }

  async set(code: string, link: CachedLink, now = Date.now()): Promise<void> {
    const secondsLeft = Math.floor((link.expiresAt - now) / 1000);
    const ttl = Math.min(MAX_TTL_SECONDS, secondsLeft);
    if (ttl <= 0) return;
    try {
      await this.redis.set(KEY_PREFIX + code, JSON.stringify(link), 'EX', ttl);
    } catch (error) {
      this.logger.warn(`Cache write failed for ${code}: ${String(error)}`);
    }
  }

  async setMissing(code: string): Promise<void> {
    try {
      await this.redis.set(
        KEY_PREFIX + code,
        MISSING,
        'EX',
        MISSING_TTL_SECONDS,
      );
    } catch (error) {
      this.logger.warn(`Cache write failed for ${code}: ${String(error)}`);
    }
  }

  async invalidate(code: string): Promise<void> {
    try {
      await this.redis.del(KEY_PREFIX + code);
    } catch (error) {
      // Sem invalidar, o link antigo ainda pode valer até o TTL (no máximo 1 h).
      this.logger.error(
        `Cache invalidation failed for ${code}: ${String(error)}`,
      );
    }
  }
}

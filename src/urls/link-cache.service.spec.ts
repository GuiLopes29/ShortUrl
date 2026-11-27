import Redis from 'ioredis';
import {
  LinkCacheService,
  MAX_TTL_SECONDS,
  MISSING_TTL_SECONDS,
} from './link-cache.service';

const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);

function fakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve('OK');
    }),
    del: jest.fn((key: string) => Promise.resolve(store.delete(key) ? 1 : 0)),
  };
}

describe('LinkCacheService', () => {
  let redis: ReturnType<typeof fakeRedis>;
  let cache: LinkCacheService;

  beforeEach(() => {
    redis = fakeRedis();
    cache = new LinkCacheService(redis as unknown as Redis);
  });

  it('distinguishes a miss (undefined) from a known-missing code (null)', async () => {
    await expect(cache.get('abc1234')).resolves.toBeUndefined();

    await cache.setMissing('abc1234');

    await expect(cache.get('abc1234')).resolves.toBeNull();
    expect(redis.set).toHaveBeenCalledWith(
      'link:abc1234',
      expect.any(String),
      'EX',
      MISSING_TTL_SECONDS,
    );
  });

  it('round-trips a cached link', async () => {
    const link = { id: 1, url: 'https://x.com', expiresAt: NOW + 10_000_000 };
    await cache.set('abc1234', link, NOW);

    await expect(cache.get('abc1234')).resolves.toEqual(link);
  });

  it('caps the TTL at one hour', async () => {
    await cache.set(
      'abc1234',
      { id: 1, url: 'https://x.com', expiresAt: NOW + 30 * 86_400_000 },
      NOW,
    );

    expect(redis.set).toHaveBeenCalledWith(
      'link:abc1234',
      expect.any(String),
      'EX',
      MAX_TTL_SECONDS,
    );
  });

  it('never caches past the link expiration', async () => {
    await cache.set(
      'abc1234',
      { id: 1, url: 'https://x.com', expiresAt: NOW + 90_000 },
      NOW,
    );

    expect(redis.set).toHaveBeenCalledWith(
      'link:abc1234',
      expect.any(String),
      'EX',
      90,
    );
  });

  it('skips links that are already expired', async () => {
    await cache.set(
      'abc1234',
      { id: 1, url: 'https://x.com', expiresAt: NOW - 1 },
      NOW,
    );

    expect(redis.set).not.toHaveBeenCalled();
  });

  it('treats Redis failures as a miss instead of breaking the redirect', async () => {
    redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
    redis.set.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(cache.get('abc1234')).resolves.toBeUndefined();
    await expect(cache.setMissing('abc1234')).resolves.toBeUndefined();
  });

  it('invalidates a key', async () => {
    await cache.setMissing('abc1234');
    await cache.invalidate('abc1234');

    await expect(cache.get('abc1234')).resolves.toBeUndefined();
  });
});

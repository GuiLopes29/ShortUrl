import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { QueryFailedError, Repository } from 'typeorm';
import { ClickJobData } from './clicks/clicks.constants';
import { CodeGenerator } from './code-generator';
import { UrlDailyClick } from './entities/url-daily-click.entity';
import { Url } from './entities/url.entity';
import { LinkCacheService } from './link-cache.service';
import { MAX_CODE_ATTEMPTS, STATS_DAYS, UrlsService } from './urls.service';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);

function uniqueViolation(): QueryFailedError {
  return new QueryFailedError(
    'INSERT',
    [],
    Object.assign(new Error('dup'), { code: '23505' }),
  );
}

function makeUrl(overrides: Partial<Url> = {}): Url {
  return Object.assign(new Url(), {
    id: 1,
    code: 'abc1234',
    originalUrl: 'https://destino.com/pagina',
    clicks: 0,
    expiresAt: new Date(NOW + 10 * DAY),
    deletedAt: null,
    ownerId: 7,
    createdAt: new Date(NOW - DAY),
    updatedAt: new Date(NOW - DAY),
    ...overrides,
  });
}

describe('UrlsService', () => {
  let service: UrlsService;
  let urls: jest.Mocked<
    Pick<
      Repository<Url>,
      'create' | 'save' | 'findOne' | 'findAndCount' | 'softDelete'
    >
  >;
  let daily: jest.Mocked<Pick<Repository<UrlDailyClick>, 'find'>>;
  let cache: jest.Mocked<
    Pick<LinkCacheService, 'get' | 'set' | 'setMissing' | 'invalidate'>
  >;
  let codes: jest.Mocked<Pick<CodeGenerator, 'generate'>>;
  let queue: jest.Mocked<Pick<Queue<ClickJobData>, 'add'>>;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    urls = {
      create: jest.fn((data: Partial<Url>) => Object.assign(new Url(), data)),
      save: jest.fn((url: Url) =>
        Promise.resolve(
          Object.assign(url, {
            id: url.id ?? 1,
            createdAt: new Date(NOW),
            clicks: url.clicks ?? 0,
          }),
        ),
      ),
      findOne: jest.fn(),
      findAndCount: jest.fn(),
      softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
    } as never;
    daily = { find: jest.fn().mockResolvedValue([]) };
    cache = {
      get: jest.fn().mockResolvedValue(undefined),
      set: jest.fn().mockResolvedValue(undefined),
      setMissing: jest.fn().mockResolvedValue(undefined),
      invalidate: jest.fn().mockResolvedValue(undefined),
    };
    codes = { generate: jest.fn().mockReturnValue('Code123') };
    queue = { add: jest.fn().mockResolvedValue({}) } as never;
    const config = new ConfigService({
      PUBLIC_BASE_URL: 'https://sho.rt/',
      LINK_DEFAULT_TTL_DAYS: 120,
    });

    service = new UrlsService(
      urls as unknown as Repository<Url>,
      daily as unknown as Repository<UrlDailyClick>,
      queue as unknown as Queue<ClickJobData>,
      cache as unknown as LinkCacheService,
      codes,
      config,
    );
  });

  afterEach(() => jest.useRealTimers());

  describe('create', () => {
    it('creates a link with the default expiration and the public short URL', async () => {
      const result = await service.create({ url: 'https://destino.com/a' });

      expect(result.code).toBe('Code123');
      expect(result.shortUrl).toBe('https://sho.rt/Code123');
      expect(result.expiresAt).toEqual(new Date(NOW + 120 * DAY));
      expect(urls.create).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: null }),
      );
    });

    it('uses expiresInDays and the owner when given', async () => {
      const result = await service.create(
        { url: 'https://destino.com/a', expiresInDays: 7 },
        42,
      );

      expect(result.expiresAt).toEqual(new Date(NOW + 7 * DAY));
      expect(urls.create).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: 42 }),
      );
    });

    it('retries with a new code when the generated one collides', async () => {
      codes.generate
        .mockReturnValueOnce('dupCode')
        .mockReturnValueOnce('newCode');
      urls.save.mockRejectedValueOnce(uniqueViolation());

      const result = await service.create({ url: 'https://destino.com/a' });

      expect(result.code).toBe('newCode');
      expect(urls.save).toHaveBeenCalledTimes(2);
    });

    it(`gives up after ${MAX_CODE_ATTEMPTS} collisions`, async () => {
      urls.save.mockRejectedValue(uniqueViolation());

      await expect(
        service.create({ url: 'https://destino.com/a' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(urls.save).toHaveBeenCalledTimes(MAX_CODE_ATTEMPTS);
    });

    it('does not swallow unexpected database errors', async () => {
      urls.save.mockRejectedValueOnce(new Error('connection lost'));

      await expect(
        service.create({ url: 'https://destino.com/a' }),
      ).rejects.toThrow('connection lost');
      expect(urls.save).toHaveBeenCalledTimes(1);
    });

    it('returns 409 when the alias is already taken', async () => {
      urls.save.mockRejectedValueOnce(uniqueViolation());

      await expect(
        service.create({ url: 'https://destino.com/a', alias: 'promo' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects reserved aliases', async () => {
      await expect(
        service.create({ url: 'https://destino.com/a', alias: 'Docs' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(urls.save).not.toHaveBeenCalled();
    });

    it('rejects links pointing to the shortener itself', async () => {
      await expect(
        service.create({ url: 'https://SHO.RT/abc' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('resolve', () => {
    it('serves a cache hit without touching the database', async () => {
      cache.get.mockResolvedValue({
        id: 5,
        url: 'https://x.com',
        expiresAt: NOW + DAY,
      });

      await expect(service.resolve('abc1234')).resolves.toEqual({
        id: 5,
        url: 'https://x.com',
      });
      expect(urls.findOne).not.toHaveBeenCalled();
    });

    it('answers 404 from the negative cache without touching the database', async () => {
      cache.get.mockResolvedValue(null);

      await expect(service.resolve('abc1234')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(urls.findOne).not.toHaveBeenCalled();
    });

    it('loads from the database on a miss and fills the cache', async () => {
      urls.findOne.mockResolvedValue(makeUrl());

      await expect(service.resolve('abc1234')).resolves.toEqual({
        id: 1,
        url: 'https://destino.com/pagina',
      });
      expect(cache.set).toHaveBeenCalledWith(
        'abc1234',
        { id: 1, url: 'https://destino.com/pagina', expiresAt: NOW + 10 * DAY },
        NOW,
      );
    });

    it('marks unknown (or deleted) codes in the negative cache', async () => {
      urls.findOne.mockResolvedValue(null);

      await expect(service.resolve('abc1234')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(cache.setMissing).toHaveBeenCalledWith('abc1234');
    });

    it('answers 410 for an expired link', async () => {
      urls.findOne.mockResolvedValue(makeUrl({ expiresAt: new Date(NOW - 1) }));

      await expect(service.resolve('abc1234')).rejects.toBeInstanceOf(
        GoneException,
      );
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('answers 410 when a cached link has just expired', async () => {
      cache.get.mockResolvedValue({
        id: 5,
        url: 'https://x.com',
        expiresAt: NOW,
      });

      await expect(service.resolve('abc1234')).rejects.toBeInstanceOf(
        GoneException,
      );
      expect(cache.invalidate).toHaveBeenCalledWith('abc1234');
    });

    it('rejects malformed codes before any lookup', async () => {
      await expect(service.resolve('a.b')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(cache.get).not.toHaveBeenCalled();
    });
  });

  describe('trackClick', () => {
    it('enqueues the click with retries', () => {
      service.trackClick(9);

      expect(queue.add).toHaveBeenCalledWith(
        'click',
        { urlId: 9, at: NOW },
        expect.objectContaining({ attempts: 3 }),
      );
    });

    it('never throws if the queue is down', async () => {
      queue.add.mockRejectedValue(new Error('redis down'));

      expect(() => service.trackClick(9)).not.toThrow();
      await Promise.resolve();
    });
  });

  describe('ownership', () => {
    it("answers 404 when deleting someone else's link", async () => {
      urls.findOne.mockResolvedValue(makeUrl({ ownerId: 7 }));

      await expect(service.remove('abc1234', 99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(urls.softDelete).not.toHaveBeenCalled();
    });

    it('anonymous links cannot be managed by anyone', async () => {
      urls.findOne.mockResolvedValue(makeUrl({ ownerId: null }));

      await expect(
        service.update('abc1234', 7, { url: 'https://y.com' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('soft-deletes and invalidates the cache', async () => {
      urls.findOne.mockResolvedValue(makeUrl());

      await service.remove('abc1234', 7);

      expect(urls.softDelete).toHaveBeenCalledWith({ id: 1 });
      expect(cache.invalidate).toHaveBeenCalledWith('abc1234');
    });

    it('keeps the expiration when only the destination changes, and invalidates the cache', async () => {
      const url = makeUrl();
      const originalExpiry = url.expiresAt;
      urls.findOne.mockResolvedValue(url);

      const result = await service.update('abc1234', 7, {
        url: 'https://novo.com',
      });

      expect(result.originalUrl).toBe('https://novo.com');
      expect(result.expiresAt).toBe(originalExpiry);
      expect(cache.invalidate).toHaveBeenCalledWith('abc1234');
    });

    it('rejects an empty update', async () => {
      await expect(service.update('abc1234', 7, {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('stats', () => {
    it('returns the last 30 days, filling days without clicks with zero', async () => {
      urls.findOne.mockResolvedValue(makeUrl({ clicks: 5 }));
      daily.find.mockResolvedValue([
        Object.assign(new UrlDailyClick(), {
          urlId: 1,
          day: '2026-11-27',
          count: 3,
        }),
        Object.assign(new UrlDailyClick(), {
          urlId: 1,
          day: '2026-11-20',
          count: 2,
        }),
      ]);

      const stats = await service.stats('abc1234', 7, NOW);

      expect(stats.totalClicks).toBe(5);
      expect(stats.days).toHaveLength(STATS_DAYS);
      expect(stats.days[0].day).toBe('2026-10-29');
      expect(stats.days[STATS_DAYS - 1]).toEqual({
        day: '2026-11-27',
        clicks: 3,
      });
      expect(stats.days.find((d) => d.day === '2026-11-20')?.clicks).toBe(2);
      expect(stats.days.filter((d) => d.clicks === 0)).toHaveLength(
        STATS_DAYS - 2,
      );
    });
  });
});

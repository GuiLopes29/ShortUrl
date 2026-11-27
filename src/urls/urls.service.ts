import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { isUniqueViolation } from '../database/postgres-errors';
import {
  CLICK_JOB,
  CLICK_JOB_OPTIONS,
  CLICKS_QUEUE,
  ClickJobData,
} from './clicks/clicks.constants';
import { clickDay } from './clicks/clicks.processor';
import {
  CodeGenerator,
  CODE_PATTERN,
  RESERVED_ALIASES,
} from './code-generator';
import { CreateUrlDto } from './dto/create-url.dto';
import { UpdateUrlDto } from './dto/update-url.dto';
import {
  UrlListResponseDto,
  UrlResponseDto,
  UrlStatsDto,
} from './dto/url-response.dto';
import { UrlDailyClick } from './entities/url-daily-click.entity';
import { Url } from './entities/url.entity';
import { LinkCacheService } from './link-cache.service';

export const MAX_CODE_ATTEMPTS = 5;
export const STATS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ResolvedLink {
  id: number;
  url: string;
}

@Injectable()
export class UrlsService {
  private readonly logger = new Logger(UrlsService.name);
  private readonly baseUrl: string;
  private readonly publicHost: string;
  private readonly defaultTtlDays: number;

  constructor(
    @InjectRepository(Url) private readonly urls: Repository<Url>,
    @InjectRepository(UrlDailyClick)
    private readonly dailyClicks: Repository<UrlDailyClick>,
    @InjectQueue(CLICKS_QUEUE)
    private readonly clicksQueue: Queue<ClickJobData>,
    private readonly cache: LinkCacheService,
    private readonly codes: CodeGenerator,
    config: ConfigService,
  ) {
    this.baseUrl = config
      .get<string>('PUBLIC_BASE_URL', 'http://localhost:3000')
      .replace(/\/+$/, '');
    this.publicHost = new URL(this.baseUrl).host.toLowerCase();
    this.defaultTtlDays = Number(config.get('LINK_DEFAULT_TTL_DAYS', 120));
  }

  async create(dto: CreateUrlDto, ownerId?: number): Promise<UrlResponseDto> {
    const originalUrl = this.checkTarget(dto.url);
    const expiresAt = this.expiryFrom(dto.expiresInDays);

    if (dto.alias) {
      if (RESERVED_ALIASES.has(dto.alias.toLowerCase())) {
        throw new BadRequestException('This alias is reserved');
      }
      try {
        return this.toResponse(
          await this.insert(dto.alias, originalUrl, expiresAt, ownerId),
        );
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictException('Alias already in use');
        }
        throw error;
      }
    }

    // Colisão de código é rara, mas possível: o índice único detecta e geramos outro.
    for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
      try {
        return this.toResponse(
          await this.insert(
            this.codes.generate(),
            originalUrl,
            expiresAt,
            ownerId,
          ),
        );
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        this.logger.warn(`Short code collision (attempt ${attempt})`);
      }
    }
    throw new ServiceUnavailableException('Could not generate a unique code');
  }

  /** Caminho quente do redirecionamento: Redis primeiro, Postgres só quando falta no cache. */
  async resolve(code: string, now = Date.now()): Promise<ResolvedLink> {
    if (!CODE_PATTERN.test(code)) throw new NotFoundException('Link not found');

    const cached = await this.cache.get(code);
    if (cached === null) throw new NotFoundException('Link not found');
    if (cached) {
      if (cached.expiresAt <= now) {
        await this.cache.invalidate(code);
        throw new GoneException('Link has expired');
      }
      return { id: cached.id, url: cached.url };
    }

    // Links apagados (deleted_at) já ficam de fora desta consulta.
    const url = await this.urls.findOne({ where: { code } });
    if (!url) {
      await this.cache.setMissing(code);
      throw new NotFoundException('Link not found');
    }
    if (url.expiresAt.getTime() <= now) {
      throw new GoneException('Link has expired');
    }

    await this.cache.set(
      code,
      { id: url.id, url: url.originalUrl, expiresAt: url.expiresAt.getTime() },
      now,
    );
    return { id: url.id, url: url.originalUrl };
  }

  /** Enfileira o clique sem esperar: o redirecionamento não depende da fila. */
  trackClick(urlId: number): void {
    this.clicksQueue
      .add(CLICK_JOB, { urlId, at: Date.now() }, CLICK_JOB_OPTIONS)
      .catch((error: unknown) =>
        this.logger.error(
          `Failed to enqueue click for ${urlId}: ${String(error)}`,
        ),
      );
  }

  async listForOwner(
    ownerId: number,
    page: number,
    limit: number,
  ): Promise<UrlListResponseDto> {
    const [rows, total] = await this.urls.findAndCount({
      where: { ownerId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      items: rows.map((url) => this.toResponse(url)),
      page,
      limit,
      total,
    };
  }

  async update(
    code: string,
    ownerId: number,
    dto: UpdateUrlDto,
  ): Promise<UrlResponseDto> {
    if (dto.url === undefined && dto.expiresInDays === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    const url = await this.findOwned(code, ownerId);
    if (dto.url !== undefined) url.originalUrl = this.checkTarget(dto.url);
    // A validade só muda quando pedida (antes, qualquer alteração reiniciava os 120 dias).
    if (dto.expiresInDays !== undefined) {
      url.expiresAt = this.expiryFrom(dto.expiresInDays);
    }
    const saved = await this.urls.save(url);
    await this.cache.invalidate(code);
    return this.toResponse(saved);
  }

  async remove(code: string, ownerId: number): Promise<void> {
    const url = await this.findOwned(code, ownerId);
    await this.urls.softDelete({ id: url.id });
    await this.cache.invalidate(code);
  }

  async stats(
    code: string,
    ownerId: number,
    now = Date.now(),
  ): Promise<UrlStatsDto> {
    const url = await this.findOwned(code, ownerId);
    const firstDay = clickDay(now - (STATS_DAYS - 1) * DAY_MS);
    const rows = await this.dailyClicks.find({
      where: { urlId: url.id, day: MoreThanOrEqual(firstDay) },
    });
    const byDay = new Map(rows.map((row) => [row.day, row.count]));

    const days = Array.from({ length: STATS_DAYS }, (_, i) => {
      const day = clickDay(now - (STATS_DAYS - 1 - i) * DAY_MS);
      return { day, clicks: byDay.get(day) ?? 0 };
    });
    return { code: url.code, totalClicks: url.clicks, days };
  }

  /**
   * Link de outro usuário responde 404, como se não existisse:
   * não confirma que o código está em uso.
   */
  private async findOwned(code: string, ownerId: number): Promise<Url> {
    const url = await this.urls.findOne({ where: { code } });
    if (!url || url.ownerId !== ownerId) {
      throw new NotFoundException('Link not found');
    }
    return url;
  }

  private insert(
    code: string,
    originalUrl: string,
    expiresAt: Date,
    ownerId?: number,
  ): Promise<Url> {
    return this.urls.save(
      this.urls.create({
        code,
        originalUrl,
        expiresAt,
        ownerId: ownerId ?? null,
      }),
    );
  }

  /** Impede link para o próprio encurtador (laços de redirecionamento). */
  private checkTarget(rawUrl: string): string {
    const target = new URL(rawUrl);
    if (target.host.toLowerCase() === this.publicHost) {
      throw new BadRequestException('Links to this service are not allowed');
    }
    return rawUrl;
  }

  private expiryFrom(days?: number): Date {
    return new Date(Date.now() + (days ?? this.defaultTtlDays) * DAY_MS);
  }

  private toResponse(url: Url): UrlResponseDto {
    return {
      code: url.code,
      shortUrl: `${this.baseUrl}/${url.code}`,
      originalUrl: url.originalUrl,
      clicks: url.clicks ?? 0,
      expiresAt: url.expiresAt,
      createdAt: url.createdAt,
    };
  }
}

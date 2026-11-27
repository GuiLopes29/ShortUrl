import { ApiProperty } from '@nestjs/swagger';

export class UrlResponseDto {
  @ApiProperty({ example: 'aZ3kQ9x' })
  code: string;

  @ApiProperty({ example: 'http://localhost:3000/aZ3kQ9x' })
  shortUrl: string;

  @ApiProperty({ example: 'https://www.exemplo.com.br/uma/pagina/bem/longa' })
  originalUrl: string;

  @ApiProperty({ example: 0 })
  clicks: number;

  @ApiProperty()
  expiresAt: Date;

  @ApiProperty()
  createdAt: Date;
}

export class UrlListResponseDto {
  @ApiProperty({ type: [UrlResponseDto] })
  items: UrlResponseDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 42 })
  total: number;
}

export class DailyClicksDto {
  @ApiProperty({ example: '2026-11-27' })
  day: string;

  @ApiProperty({ example: 12 })
  clicks: number;
}

export class UrlStatsDto {
  @ApiProperty({ example: 'aZ3kQ9x' })
  code: string;

  @ApiProperty({ example: 340 })
  totalClicks: number;

  @ApiProperty({
    type: [DailyClicksDto],
    description: 'Últimos 30 dias (UTC).',
  })
  days: DailyClicksDto[];
}

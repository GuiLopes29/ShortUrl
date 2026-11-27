import { Controller, Get, Header, Param, Redirect } from '@nestjs/common';
import {
  ApiFoundResponse,
  ApiGoneResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UrlsService } from './urls.service';

/** Fica na raiz (fora do prefixo /api): GET /:code. */
@ApiTags('redirect')
@Controller()
export class RedirectController {
  constructor(private readonly urlsService: UrlsService) {}

  @Get(':code')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  // 302 sem cache no navegador: cada visita passa pela API e o clique é contado.
  @Header('Cache-Control', 'no-store')
  @Redirect()
  @ApiOperation({ summary: 'Redirect to the original URL' })
  @ApiFoundResponse({ description: 'Redirects (302) to the original URL.' })
  @ApiNotFoundResponse({ description: 'Unknown or deleted link.' })
  @ApiGoneResponse({ description: 'Expired link.' })
  async redirect(
    @Param('code') code: string,
  ): Promise<{ url: string; statusCode: number }> {
    const link = await this.urlsService.resolve(code);
    this.urlsService.trackClick(link.id);
    return { url: link.url, statusCode: 302 };
  }
}

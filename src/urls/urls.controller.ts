import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CreateUrlDto } from './dto/create-url.dto';
import { ListUrlsQueryDto } from './dto/list-urls.query.dto';
import { UpdateUrlDto } from './dto/update-url.dto';
import {
  UrlListResponseDto,
  UrlResponseDto,
  UrlStatsDto,
} from './dto/url-response.dto';
import { UrlsService } from './urls.service';

@ApiTags('urls')
@Controller('urls')
export class UrlsController {
  constructor(private readonly urlsService: UrlsService) {}

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Shorten a URL',
    description:
      'Works without login (anonymous link). With a valid token, the link belongs to the user.',
  })
  @ApiCreatedResponse({ type: UrlResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid URL, alias or expiration.' })
  @ApiConflictResponse({ description: 'Alias already in use.' })
  create(
    @Body() dto: CreateUrlDto,
    @CurrentUser() user?: AuthUser,
  ): Promise<UrlResponseDto> {
    return this.urlsService.create(dto, user?.id);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List my links (paginated)' })
  @ApiOkResponse({ type: UrlListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListUrlsQueryDto,
  ): Promise<UrlListResponseDto> {
    return this.urlsService.listForOwner(user.id, query.page, query.limit);
  }

  @Get(':code/stats')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Clicks of one of my links (total and last 30 days)',
  })
  @ApiOkResponse({ type: UrlStatsDto })
  @ApiNotFoundResponse()
  stats(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ): Promise<UrlStatsDto> {
    return this.urlsService.stats(code, user.id);
  }

  @Patch(':code')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change the destination and/or expiration' })
  @ApiOkResponse({ type: UrlResponseDto })
  @ApiNotFoundResponse()
  update(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: UpdateUrlDto,
  ): Promise<UrlResponseDto> {
    return this.urlsService.update(code, user.id, dto);
  }

  @Delete(':code')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete one of my links' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  remove(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ): Promise<void> {
    return this.urlsService.remove(code, user.id);
  }
}

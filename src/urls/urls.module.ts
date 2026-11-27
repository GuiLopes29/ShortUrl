import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLICKS_QUEUE } from './clicks/clicks.constants';
import { ClicksProcessor } from './clicks/clicks.processor';
import { CodeGenerator } from './code-generator';
import { UrlDailyClick } from './entities/url-daily-click.entity';
import { Url } from './entities/url.entity';
import { LinkCacheService } from './link-cache.service';
import { UrlsController } from './urls.controller';
import { UrlsService } from './urls.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Url, UrlDailyClick]),
    BullModule.registerQueue({ name: CLICKS_QUEUE }),
  ],
  providers: [UrlsService, LinkCacheService, CodeGenerator, ClicksProcessor],
  controllers: [UrlsController],
  exports: [UrlsService],
})
export class UrlsModule {}

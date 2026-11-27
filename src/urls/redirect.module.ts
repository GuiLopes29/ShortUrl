import { Module } from '@nestjs/common';
import { RedirectController } from './redirect.controller';
import { UrlsModule } from './urls.module';

/**
 * Módulo só com a rota curinga GET /:code, fora do prefixo /api.
 * Fica separado para o RouterModule aplicar o /api apenas aos módulos da API.
 */
@Module({
  imports: [UrlsModule],
  controllers: [RedirectController],
})
export class RedirectModule {}

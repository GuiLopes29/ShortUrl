import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { join } from 'path';

/**
 * Configuração compartilhada entre main.ts e os testes e2e,
 * para os testes rodarem a API exatamente como em produção.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);

  // Atrás de proxy (Render, Fly, Nginx), o limite por IP precisa do IP real do cliente.
  if (config.get<boolean>('TRUST_PROXY', false)) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  /*
   * Front estático em /. O express.static só responde quando o arquivo existe (fallthrough);
   * qualquer outro caminho segue para as rotas, então GET /:code continua valendo.
   * __dirname é src/ (ts-node, jest) ou dist/ (build): public/ fica um nível acima nos dois.
   */
  app.useStaticAssets(join(__dirname, '..', 'public'), { index: 'index.html' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.enableShutdownHooks();
}

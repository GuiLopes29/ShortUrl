import {
  ClassSerializerInterceptor,
  RequestMethod,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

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
  app.setGlobalPrefix('api', {
    exclude: [{ path: ':code', method: RequestMethod.GET }],
  });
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

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('ShortUrl API')
      .setDescription(
        'Encurtador de URLs com autenticação JWT, cache em Redis e contagem de cliques em fila.',
      )
      .setVersion('3.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('docs', app, document);

  const port = app.get(ConfigService).get<number>('PORT', 3000);
  // 0.0.0.0 explícito: o Render só alcança a API se ela escutar em todas as interfaces.
  await app.listen(port, '0.0.0.0');
  Logger.log(`API on ${await app.getUrl()} (docs at /docs)`, 'Bootstrap');
}

void bootstrap();

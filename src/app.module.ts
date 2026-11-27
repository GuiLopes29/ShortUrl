import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, RouterModule } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { envValidationSchema } from './config/env.validation';
import { buildDataSourceOptions } from './database/typeorm.options';
import { HealthModule } from './health/health.module';
import { RedisModule, redisOptionsFromUrl } from './redis/redis.module';
import { RedirectModule } from './urls/redirect.module';
import { UrlsModule } from './urls/urls.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: false },
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        buildDataSourceOptions({
          url: config.getOrThrow<string>('DATABASE_URL'),
          ssl: config.get<boolean>('DATABASE_SSL', false),
          migrationsRun: config.get<boolean>('DB_MIGRATIONS_RUN', false),
        }),
    }),
    RedisModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          ...redisOptionsFromUrl(config.getOrThrow<string>('REDIS_URL')),
          // Exigido pelo BullMQ para os workers.
          maxRetriesPerRequest: null,
        },
      }),
    }),
    // Limite padrão por IP; rotas sensíveis (login, cadastro, criação) têm limites próprios.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    AuthModule,
    UsersModule,
    HealthModule,
    UrlsModule,
    /*
     * Tudo da API fica sob /api. Antes era um prefixo global com exceção para GET /:code,
     * mas a exceção também casava com GET /urls e GET /health e tirava essas rotas do /api.
     */
    RouterModule.register([
      {
        path: 'api',
        children: [AuthModule, UsersModule, HealthModule, UrlsModule],
      },
    ]),
    // Por último: contém a rota curinga GET /:code, na raiz.
    RedirectModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

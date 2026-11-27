import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { REDIS_CLIENT } from './redis/redis.module';
import { UrlsService } from './urls/urls.service';

/**
 * Confere que o grafo de injeção do AppModule inteiro resolve (providers, guards,
 * worker da fila, health check), sem precisar de Postgres nem Redis.
 */
describe('AppModule wiring', () => {
  const env = { ...process.env };

  beforeAll(() => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgres://user:pass@127.0.0.1:1/none',
      REDIS_URL: 'redis://127.0.0.1:1',
      JWT_SECRET: 'x'.repeat(32),
    });
  });

  afterAll(() => {
    process.env = env;
  });

  it('resolves every provider', async () => {
    const fakeDataSource = {
      options: { type: 'postgres' },
      entityMetadatas: [],
      getRepository: () => ({}),
      destroy: () => Promise.resolve(),
    };
    const fakeRedis = { quit: () => Promise.resolve('OK') };

    // Importado só aqui: o ConfigModule valida o ambiente no momento do import.
    const { AppModule } = await import('./app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getDataSourceToken())
      .useValue(fakeDataSource)
      .overrideProvider(REDIS_CLIENT)
      .useValue(fakeRedis)
      .compile();

    expect(moduleRef.get(UrlsService)).toBeInstanceOf(UrlsService);
    await moduleRef.close();
  });
});

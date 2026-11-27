import { getQueueToken } from '@nestjs/bullmq';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { configureApp } from './app.setup';
import { REDIS_CLIENT } from './redis/redis.module';
import { CLICKS_QUEUE } from './urls/clicks/clicks.constants';
import { ClicksProcessor } from './urls/clicks/clicks.processor';
import { UrlsService } from './urls/urls.service';

interface ExpressLayer {
  route?: { path: string; methods: Record<string, boolean> };
}

/**
 * Sobe o AppModule inteiro (com banco, Redis e fila simulados) para conferir
 * a injeção de dependências e a tabela de rotas final, prefixo /api incluído.
 */
describe('AppModule', () => {
  const env = { ...process.env };
  let moduleRef: TestingModule;
  let app: NestExpressApplication;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgres://user:pass@127.0.0.1:1/none',
      REDIS_URL: 'redis://127.0.0.1:1',
      JWT_SECRET: 'x'.repeat(32),
    });

    // Importado só aqui: o ConfigModule valida o ambiente no momento do import.
    const { AppModule } = await import('./app.module');
    moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getDataSourceToken())
      .useValue({
        options: { type: 'postgres' },
        entityMetadatas: [],
        getRepository: () => ({}),
        destroy: () => Promise.resolve(),
      })
      .overrideProvider(REDIS_CLIENT)
      .useValue({ quit: () => Promise.resolve('OK') })
      .overrideProvider(getQueueToken(CLICKS_QUEUE))
      .useValue({ add: jest.fn(), close: () => Promise.resolve() })
      .overrideProvider(ClicksProcessor)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env = env;
  });

  it('resolves every provider', () => {
    expect(moduleRef.get(UrlsService)).toBeInstanceOf(UrlsService);
  });

  it('exposes exactly the documented routes', () => {
    const router = (
      app.getHttpAdapter().getInstance() as {
        router: { stack: ExpressLayer[] };
      }
    ).router;
    const routes = router.stack
      .filter((layer) => layer.route)
      .flatMap((layer) =>
        Object.keys(layer.route!.methods).map(
          (method) => `${method.toUpperCase()} ${layer.route!.path}`,
        ),
      )
      .sort();

    expect(routes).toEqual(
      [
        'POST /api/auth/register',
        'POST /api/auth/login',
        'GET /api/users/me',
        'PATCH /api/users/me',
        'DELETE /api/users/me',
        'GET /api/health',
        'POST /api/urls',
        'GET /api/urls',
        'GET /api/urls/:code/stats',
        'PATCH /api/urls/:code',
        'DELETE /api/urls/:code',
        'GET /:code',
      ].sort(),
    );
  });
});

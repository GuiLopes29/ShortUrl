import { GoneException, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RouterModule } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from './app.setup';
import { RedirectController } from './urls/redirect.controller';
import { UrlsController } from './urls/urls.controller';
import { UrlsService } from './urls/urls.service';

/**
 * Sobe a camada HTTP de verdade (Express 5, prefixo, pipes, cabeçalhos)
 * com o serviço simulado: roda sem Postgres nem Redis.
 */
const service = {
  resolve: jest.fn(),
  trackClick: jest.fn(),
  create: jest.fn(),
};

@Module({
  controllers: [UrlsController],
  providers: [{ provide: UrlsService, useValue: service }],
  exports: [UrlsService],
})
class FakeUrlsModule {}

@Module({ imports: [FakeUrlsModule], controllers: [RedirectController] })
class FakeRedirectModule {}

describe('HTTP routing', () => {
  let app: NestExpressApplication;
  let http: App;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ ignoreEnvFile: true }),
        FakeUrlsModule,
        RouterModule.register([{ path: 'api', module: FakeUrlsModule }]),
        FakeRedirectModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('redirects at the root, outside the /api prefix, without browser caching', async () => {
    service.resolve.mockResolvedValue({ id: 3, url: 'https://destino.com' });

    const res = await request(http).get('/abc1234').expect(302);

    expect(res.headers.location).toBe('https://destino.com');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(service.resolve).toHaveBeenCalledWith('abc1234');
    expect(service.trackClick).toHaveBeenCalledWith(3);
  });

  it('serves the frontend at / and its assets, leaving /:code to the redirect', async () => {
    const page = await request(http).get('/').expect(200);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.text).toContain('Encurtador de URLs');
    expect(page.headers['content-security-policy']).toContain(
      "script-src 'self'",
    );
    await request(http).get('/app.js').expect(200);
    await request(http).get('/styles.css').expect(200);

    service.resolve.mockResolvedValue({ id: 9, url: 'https://destino.com' });
    await request(http).get('/missing1').expect(302);
    expect(service.resolve).toHaveBeenCalledWith('missing1');
  });

  it('maps service errors to their HTTP status (410 for expired)', async () => {
    service.resolve.mockRejectedValue(new GoneException('Link has expired'));

    await request(http).get('/abc1234').expect(410);
    expect(service.trackClick).not.toHaveBeenCalled();
  });

  it('serves the API only under /api', async () => {
    service.create.mockResolvedValue({ code: 'abc1234' });

    await request(http)
      .post('/api/urls')
      .send({ url: 'https://destino.com' })
      .expect(201);
    await request(http)
      .post('/urls')
      .send({ url: 'https://destino.com' })
      .expect(404);
  });

  it('validates and whitelists the body before reaching the service', async () => {
    await request(http)
      .post('/api/urls')
      .send({ url: 'ftp://destino.com' })
      .expect(400);
    await request(http)
      .post('/api/urls')
      .send({ url: 'https://destino.com', ownerId: 1 })
      .expect(400);
    await request(http)
      .post('/api/urls')
      .send({ url: 'https://destino.com', expiresInDays: '0' })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('converts numeric strings and applies security headers', async () => {
    service.create.mockResolvedValue({ code: 'abc1234' });

    const res = await request(http)
      .post('/api/urls')
      .send({ url: 'https://destino.com', expiresInDays: '30' })
      .expect(201);

    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ expiresInDays: 30 }),
      undefined,
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

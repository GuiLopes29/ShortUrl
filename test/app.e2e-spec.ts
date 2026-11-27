import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { REDIS_CLIENT } from '../src/redis/redis.module';

/**
 * Fluxo completo contra Postgres e Redis reais (no CI: services do GitHub Actions).
 * Os testes rodam em ordem e compartilham estado (usuários, tokens, links).
 */
describe('ShortUrl API (e2e)', () => {
  let app: NestExpressApplication;
  let http: App;
  let dataSource: DataSource;
  let tokenA: string;
  let tokenB: string;
  let userAId: number;

  const userA = {
    name: 'Ana',
    email: 'ana@exemplo.com',
    password: 'senha-da-ana',
  };
  const userB = {
    name: 'Bruno',
    email: 'bruno@exemplo.com',
    password: 'senha-do-bruno',
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    http = app.getHttpServer();

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
    await dataSource.query(
      'TRUNCATE "url_daily_clicks", "urls", "users" RESTART IDENTITY CASCADE',
    );
    await app.get<Redis>(REDIS_CLIENT).flushdb();
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports database and Redis as healthy', async () => {
    const res = await request(http).get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok' });
  });

  describe('accounts', () => {
    it('registers without ever returning the password hash', async () => {
      const res = await request(http)
        .post('/api/auth/register')
        .send(userA)
        .expect(201);
      expect(res.body).toMatchObject({ name: 'Ana', email: userA.email });
      expect(res.body).not.toHaveProperty('passwordHash');
      userAId = (res.body as { id: number }).id;
    });

    it('refuses a duplicate email (409), invalid data and unknown fields (400)', async () => {
      await request(http).post('/api/auth/register').send(userA).expect(409);
      await request(http)
        .post('/api/auth/register')
        .send({ ...userB, email: 'nao-e-email' })
        .expect(400);
      await request(http)
        .post('/api/auth/register')
        .send({ ...userB, isAdmin: true })
        .expect(400);
    });

    it('does not log in with a wrong password', async () => {
      await request(http)
        .post('/api/auth/login')
        .send({ email: userA.email, password: 'errada' })
        .expect(401);
    });

    it('logs in and reads only its own account', async () => {
      const login = await request(http)
        .post('/api/auth/login')
        .send({ email: userA.email, password: userA.password })
        .expect(200);
      tokenA = (login.body as { accessToken: string }).accessToken;

      const me = await request(http)
        .get('/api/users/me')
        .set(auth(tokenA))
        .expect(200);
      expect(me.body).toMatchObject({ id: userAId, email: userA.email });
      expect(me.body).not.toHaveProperty('passwordHash');

      await request(http).post('/api/auth/register').send(userB).expect(201);
      const loginB = await request(http)
        .post('/api/auth/login')
        .send({ email: userB.email, password: userB.password })
        .expect(200);
      tokenB = (loginB.body as { accessToken: string }).accessToken;
    });

    it('rejects a token signed with another secret', async () => {
      const forged = new JwtService({ secret: 'z'.repeat(40) }).sign({
        sub: userAId,
        email: userA.email,
      });
      await request(http).get('/api/users/me').set(auth(forged)).expect(401);
      await request(http)
        .post('/api/urls')
        .set(auth(forged))
        .send({ url: 'https://exemplo.com' })
        .expect(401);
    });
  });

  describe('links', () => {
    it('shortens anonymously', async () => {
      const res = await request(http)
        .post('/api/urls')
        .send({ url: 'https://exemplo.com/anonimo' })
        .expect(201);
      expect((res.body as { code: string }).code).toMatch(/^[A-Za-z0-9]{7}$/);
    });

    it('only accepts http(s) URLs', async () => {
      await request(http)
        .post('/api/urls')
        .send({ url: 'javascript:alert(1)' })
        .expect(400);
    });

    it('creates a link with an alias and refuses taken or reserved ones', async () => {
      const res = await request(http)
        .post('/api/urls')
        .set(auth(tokenA))
        .send({ url: 'https://exemplo.com/destino', alias: 'meu-link' })
        .expect(201);
      expect(res.body).toMatchObject({
        code: 'meu-link',
        originalUrl: 'https://exemplo.com/destino',
      });

      await request(http)
        .post('/api/urls')
        .set(auth(tokenB))
        .send({ url: 'https://outro.com', alias: 'meu-link' })
        .expect(409);
      await request(http)
        .post('/api/urls')
        .set(auth(tokenA))
        .send({ url: 'https://outro.com', alias: 'docs' })
        .expect(400);
    });

    it('redirects with 302, also when served from the cache', async () => {
      for (let i = 0; i < 2; i++) {
        const res = await request(http).get('/meu-link').expect(302);
        expect(res.headers.location).toBe('https://exemplo.com/destino');
      }
    });

    it('counts the clicks through the queue', async () => {
      let total = 0;
      for (let i = 0; i < 40 && total < 2; i++) {
        const res = await request(http)
          .get('/api/urls/meu-link/stats')
          .set(auth(tokenA))
          .expect(200);
        total = (res.body as { totalClicks: number }).totalClicks;
        if (total < 2) await new Promise((r) => setTimeout(r, 250));
      }
      expect(total).toBe(2);
    });

    it("lists only the user's own links", async () => {
      const res = await request(http)
        .get('/api/urls?page=1&limit=10')
        .set(auth(tokenA))
        .expect(200);
      expect(res.body).toMatchObject({ total: 1, page: 1, limit: 10 });
    });

    it("hides other users' links (404 instead of 403)", async () => {
      await request(http)
        .get('/api/urls/meu-link/stats')
        .set(auth(tokenB))
        .expect(404);
      await request(http)
        .delete('/api/urls/meu-link')
        .set(auth(tokenB))
        .expect(404);
      await request(http).get('/meu-link').expect(302);
    });

    it('invalidates the cache when the destination changes', async () => {
      await request(http)
        .patch('/api/urls/meu-link')
        .set(auth(tokenA))
        .send({ url: 'https://exemplo.com/novo' })
        .expect(200);
      const res = await request(http).get('/meu-link').expect(302);
      expect(res.headers.location).toBe('https://exemplo.com/novo');
    });

    it('stops redirecting a deleted link', async () => {
      await request(http)
        .delete('/api/urls/meu-link')
        .set(auth(tokenA))
        .expect(204);
      await request(http).get('/meu-link').expect(404);
    });

    it('answers 410 for an expired link', async () => {
      await request(http)
        .post('/api/urls')
        .set(auth(tokenA))
        .send({ url: 'https://exemplo.com/promo', alias: 'vence-logo' })
        .expect(201);
      await dataSource.query(
        `UPDATE "urls" SET "expires_at" = now() - interval '1 minute' WHERE "code" = $1`,
        ['vence-logo'],
      );
      await request(http).get('/vence-logo').expect(410);
    });

    it('answers 404 for unknown codes', async () => {
      await request(http).get('/naoexiste').expect(404);
    });
  });

  it('limits login attempts (429)', async () => {
    let status = 0;
    for (let i = 0; i < 8 && status !== 429; i++) {
      const res = await request(http)
        .post('/api/auth/login')
        .send({ email: userA.email, password: 'errada' });
      status = res.status;
    }
    expect(status).toBe(429);
  });
});

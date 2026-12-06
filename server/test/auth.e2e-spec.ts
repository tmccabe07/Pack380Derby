import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { listRouteAccess, RouteAccess } from '../src/common/auth/access';

/**
 * Starts the whole app (DATABASE_URL from server/.env) and checks access
 * rules over HTTP. Requests rejected by the guard never reach the database,
 * and the accepted ones below only read or fail validation, so nothing is
 * written.
 */
const PARTICIPANT = 'e2e-participant-token';
const ORGANIZER = 'e2e-organizer-token';

describe('Organizer and participant access (e2e)', () => {
  jest.setTimeout(30_000);

  let app: INestApplication<App>;
  let routes: RouteAccess[];

  beforeAll(async () => {
    process.env.API_BEARER_TOKEN = PARTICIPANT;
    process.env.ORGANIZER_TOKEN = ORGANIZER;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    app = moduleRef.createNestApplication();
    // Mirrors main.ts.
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    // Every controller the running app actually registered.
    const controllers = app
      .get(DiscoveryService)
      .getControllers()
      .map((wrapper) => wrapper.metatype)
      .filter((m): m is NonNullable<typeof m> => !!m);
    routes = listRouteAccess(controllers as never);
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const send = (method: string, path: string, token?: string) => {
    // Any value works for path params: the guard runs before they're parsed.
    const url = '/api' + path.replace(/:\w+/g, '1');
    const req = http()[method.toLowerCase() as 'get'](url);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('every route that changes data rejects a participant, except voting', async () => {
    const writes = routes.filter((r) => r.method !== 'GET');
    expect(writes.length).toBeGreaterThan(20);
    for (const route of writes) {
      const res = await send(route.method, route.path, PARTICIPANT);
      const expected = route.path === '/voting' ? 400 : 403;
      // 400 for voting: allowed past the guard, then the empty body fails validation.
      expect(`${route.method} ${route.path} -> ${res.status}`).toBe(
        `${route.method} ${route.path} -> ${expected}`,
      );
    }
  });

  it('every route rejects a missing or wrong token', async () => {
    for (const route of routes) {
      expect((await send(route.method, route.path)).status).toBe(401);
      expect((await send(route.method, route.path, 'wrong')).status).toBe(401);
    }
  });

  it('participants can read vote categories but not vote totals', async () => {
    await send('GET', '/voting/category', PARTICIPANT).expect(200);
    await send('GET', '/voting', PARTICIPANT).expect(403);
    await send('GET', '/voting/category/1/scores', PARTICIPANT).expect(403);
  });

  it('organizers get past the guard on routes that change data', async () => {
    // 404, not 403: the request reached the handler.
    await send('DELETE', '/voting/999999', ORGANIZER).expect(404);
  });

  it('does not accept a token in the query string', async () => {
    await http().get(`/api/racer?token=${ORGANIZER}`).expect(401);
    await http().get(`/api/racer?access_token=${ORGANIZER}`).expect(401);
  });

  it('reports the caller’s role', async () => {
    await send('GET', '/auth/me', ORGANIZER).expect(200, {
      role: 'organizer',
    });
    await send('GET', '/auth/me', PARTICIPANT).expect(200, {
      role: 'participant',
    });
  });
});

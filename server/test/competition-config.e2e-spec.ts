import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, CompetitionConfig } from '@prisma/client';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { CompetitionModule } from '../src/competition/competition.module';

/**
 * Integration test against the real database (DATABASE_URL from server/.env).
 * Verifies competition config survives an application restart. The original
 * config row is restored afterwards so a developer's local setup is untouched.
 */
/** Error body message: a string from the service, or an array from request validation. */
const messageOf = (res: request.Response) =>
  (res.body as { message: string | string[] }).message;

describe('Competition config persistence (e2e)', () => {
  // Real database plus two app startups per test; the 5s default can be too
  // tight on a cold start.
  jest.setTimeout(30_000);

  const prisma = new PrismaClient();
  let original: CompetitionConfig | null;
  let app: INestApplication<App> | undefined;

  // Mirrors the relevant setup in main.ts. The auth guard is registered in
  // AppModule, so it isn't active here.
  const startApp = async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [CompetitionModule],
    }).compile();
    const nestApp = moduleRef.createNestApplication<INestApplication<App>>();
    nestApp.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await nestApp.init();
    return nestApp;
  };

  beforeAll(async () => {
    original = await prisma.competitionConfig.findUnique({ where: { id: 1 } });
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  afterAll(async () => {
    if (original) {
      const { numLanes, usableLanes, semifinalMultiplier, finalMultiplier } =
        original;
      await prisma.competitionConfig.update({
        where: { id: 1 },
        data: { numLanes, usableLanes, semifinalMultiplier, finalMultiplier },
      });
    } else {
      await prisma.competitionConfig.deleteMany({ where: { id: 1 } });
    }
    await prisma.$disconnect();
  });

  it('keeps config across a restart', async () => {
    app = await startApp();
    const config = {
      numLanes: 4,
      usableLanes: [1, 2, 4],
      semifinalMultiplier: 3,
      finalMultiplier: 2,
    };
    await request(app.getHttpServer())
      .put('/competition/config')
      .send(config)
      .expect(200)
      .expect({ ...config, usableLaneCount: 3 });
    await app.close();

    app = await startApp();
    await request(app.getHttpServer())
      .get('/competition/config')
      .expect(200)
      .expect({ ...config, usableLaneCount: 3 });
  });

  it('persists changes made through the legacy routes', async () => {
    app = await startApp();
    await request(app.getHttpServer())
      .put('/competition/total-lanes')
      .send({ numLanes: 5 })
      .expect(200);
    await request(app.getHttpServer())
      .post('/competition/usable-lanes')
      .send({ usableLanes: [2, 3, 5] })
      .expect(201);
    await app.close();

    app = await startApp();
    await request(app.getHttpServer())
      .get('/competition/laneconfig')
      .expect(200)
      .expect({ numLanes: 5, usableLanes: [2, 3, 5], usableLaneCount: 3 });
  });

  it('rejects usable lanes outside 1..numLanes', async () => {
    app = await startApp();
    await request(app.getHttpServer())
      .put('/competition/config')
      .send({ numLanes: 4, usableLanes: [1, 5] })
      .expect(400)
      .expect((res) =>
        expect(messageOf(res)).toMatch(/^Lane 5 isn't on a 4-lane track\./),
      );
    // Rejected by request validation before reaching the service.
    await request(app.getHttpServer())
      .put('/competition/config')
      .send({ numLanes: 9 })
      .expect(400)
      .expect((res) =>
        expect(messageOf(res)).toContain('The track can have 1 to 6 lanes.'),
      );
    await request(app.getHttpServer())
      .put('/competition/usable-lanes')
      .send({ usableLanes: [0] })
      .expect(400);
  });

  it('rejects fractional multipliers', async () => {
    app = await startApp();
    await request(app.getHttpServer())
      .put('/competition/config')
      .send({ semifinalMultiplier: 1.5 })
      .expect(400);
    await request(app.getHttpServer())
      .put('/competition/final-multiplier')
      .send({ multiplier: 1.5 })
      .expect(400)
      .expect((res) =>
        expect(messageOf(res)).toContain(
          'Multipliers must be whole numbers of 1 or more (the number of full heats that advance).',
        ),
      );
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { ResultsService } from './results.service';
import { PrismaService } from '../prisma/prisma.service';
import { RaceStage } from '../common/types/race.types';

/** The where clause of the first query. */
const whereOf = (mock: jest.Mock): Record<string, unknown> =>
  (mock.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;

describe('ResultsService', () => {
  let service: ResultsService;
  let findMany: jest.Mock;
  let findCars: jest.Mock;

  let findConfig: jest.Mock;

  beforeEach(async () => {
    findConfig = jest.fn().mockResolvedValue(null);
    findMany = jest.fn();
    findCars = jest.fn().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResultsService,
        {
          provide: PrismaService,
          useValue: {
            heatLane: { findMany },
            car: { findMany: findCars },
            competitionConfig: { findUnique: findConfig },
          },
        },
      ],
    }).compile();

    service = module.get<ResultsService>(ResultsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('final standings (#87)', () => {
    /** A scored cub final lane. */
    const finalLane = (carId: number, result: number) => ({
      carId,
      result,
      racerType: 'cub',
      raceType: RaceStage.FINAL,
      car: { racer: { rank: 'wolf' } },
    });

    it('orders cars tied in the final by their run-off and gives places', async () => {
      // Cars 3 and 4 tied for 3rd; car 4 won the run-off.
      findMany
        .mockResolvedValueOnce([
          finalLane(1, 1),
          finalLane(2, 2),
          finalLane(3, 3),
          finalLane(4, 3),
        ])
        .mockResolvedValueOnce([
          { raceId: 9, carId: 3, result: 2 },
          { raceId: 9, carId: 4, result: 1 },
        ]);

      const results = await service.getUnifiedResults('30,cub');

      expect(results.map((r) => [r.carId, r.place, r.weightedTotal])).toEqual([
        [1, 1, 100],
        [2, 2, 200],
        [4, 3, 300],
        [3, 4, 300],
      ]);
      // The run-off query keeps the division filter.
      expect(findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            racerType: 'cub',
            raceType: RaceStage.FINAL_DEADHEAT,
          }) as unknown,
        }),
      );
    });

    it('shows cars still tied sharing a place', async () => {
      findMany
        .mockResolvedValueOnce([
          finalLane(1, 2),
          finalLane(2, 2),
          finalLane(3, 3),
        ])
        .mockResolvedValueOnce([]);

      const results = await service.getUnifiedResults('30,cub');

      expect(results.map((r) => r.place)).toEqual([1, 1, 3]);
    });

    it('does not add places outside the final', async () => {
      findMany.mockResolvedValueOnce([
        { ...finalLane(1, 1), raceType: RaceStage.SEMIFINAL },
      ]);

      const results = await service.getUnifiedResults('20,cub');

      expect(results[0].place).toBeUndefined();
      expect(findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('provisional standings (#89)', () => {
    const lane = (carId: number, heatId: number, result: number | null) => ({
      carId,
      heatId,
      raceId: 1,
      result,
      racerType: 'cub',
      raceType: RaceStage.PRELIMINARY,
      car: { racer: { rank: 'wolf' } },
    });

    it('lists a car with heats still to run below one that has run them all', async () => {
      // Car 1 has one 1st; car 2 has run all four heats, all 2nd.
      findMany.mockResolvedValueOnce([
        lane(1, 0, 1),
        lane(2, 0, 2),
        lane(2, 1, 2),
        lane(2, 2, 2),
        lane(2, 3, 2),
        lane(1, 4, null),
        lane(1, 5, null),
        lane(1, 6, null),
      ]);

      const results = await service.getUnifiedResults('10,cub');

      expect(results.map((r) => r.carId)).toEqual([2, 1]);
      expect(results[1]).toMatchObject({
        heatsRun: 1,
        heatsScheduled: 4,
        weightedTotal: 100,
        stageHeatsRun: 4,
        stageHeatsTotal: 7,
      });
    });

    it('does not count a heat as run until every lane has a place', async () => {
      findMany.mockResolvedValueOnce([lane(1, 0, 1), lane(2, 0, null)]);

      const results = await service.getUnifiedResults('10,cub');

      expect(results[0]).toMatchObject({
        stageHeatsRun: 0,
        stageHeatsTotal: 1,
      });
      expect(results[1]).toMatchObject({ carId: 2, heatsRun: 0 });
    });

    it('has no standings before any place is entered', async () => {
      findMany.mockResolvedValueOnce([lane(1, 0, null), lane(2, 0, 0)]);

      expect(await service.getUnifiedResults('10,cub')).toEqual([]);
    });

    it('gives no final place to a car with heats still to run', async () => {
      findMany
        .mockResolvedValueOnce(
          [lane(1, 0, 1), lane(2, 0, 2), lane(3, 1, null)].map((l) => ({
            ...l,
            raceType: RaceStage.FINAL,
          })),
        )
        .mockResolvedValueOnce([]);

      const results = await service.getUnifiedResults('30,cub');

      expect(results.map((r) => [r.carId, r.place])).toEqual([
        [1, 1],
        [2, 2],
        [3, undefined],
      ]);
    });
  });

  describe('car and racer details (#89)', () => {
    it('adds them to every result with one query', async () => {
      findMany.mockResolvedValueOnce(
        [1, 2].map((carId) => ({
          carId,
          heatId: 0,
          raceId: 1,
          result: carId,
          racerType: 'cub',
          raceType: RaceStage.PRELIMINARY,
          car: { racer: { rank: 'wolf' } },
        })),
      );
      findCars.mockResolvedValue(
        [2, 1].map((id) => ({
          id,
          carNumber: 10 + id,
          name: `Car ${id}`,
          racerId: 20 + id,
          racer: { name: `Racer ${id}`, den: 'Den 5', rank: 'wolf' },
        })),
      );

      const results = await service.getUnifiedResults('10,cub');

      expect(results[0]).toMatchObject({
        carId: 1,
        carNumber: 11,
        carName: 'Car 1',
        racerId: 21,
        racerName: 'Racer 1',
        den: 'Den 5',
        racerRank: 'wolf',
      });
      expect(findCars).toHaveBeenCalledTimes(1);
    });

    it('asks for pack instead of den in a multi-pack event (#103)', async () => {
      findConfig.mockResolvedValue({ multiPack: true });
      findMany.mockResolvedValueOnce([
        {
          carId: 1,
          heatId: 0,
          raceId: 1,
          result: 1,
          racerType: 'cub',
          raceType: RaceStage.PRELIMINARY,
          car: { racer: { rank: 'wolf' } },
        },
      ]);

      await service.getUnifiedResults('10,cub');

      const [[query]] = findCars.mock.calls as [
        [{ select: { racer: unknown } }],
      ];
      expect(query.select.racer).toEqual({
        select: { name: true, den: false, pack: true, rank: true },
      });
    });
  });

  describe('unpublished rounds (#97)', () => {
    it('leaves hidden rounds out of the query', async () => {
      findMany.mockResolvedValue([]);
      await service.getUnifiedResults('cub', undefined, [
        {
          racerType: 'cub',
          raceTypes: [RaceStage.FINAL, RaceStage.FINAL_DEADHEAT],
        },
      ]);
      expect(whereOf(findMany).NOT).toEqual([
        {
          racerType: 'cub',
          raceType: { in: [RaceStage.FINAL, RaceStage.FINAL_DEADHEAT] },
        },
      ]);
    });

    it('adds no exclusion when everything is visible', async () => {
      findMany.mockResolvedValue([]);
      await service.getUnifiedResults('cub');
      expect(whereOf(findMany).NOT).toBeUndefined();
    });
  });
});

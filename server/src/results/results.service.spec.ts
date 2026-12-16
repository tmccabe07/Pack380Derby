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

  beforeEach(async () => {
    findMany = jest.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResultsService,
        { provide: PrismaService, useValue: { heatLane: { findMany } } },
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

import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { RaceService } from './race.service';
import { PrismaService } from '../prisma/prisma.service';
import { RaceProgressionService } from './services/race-progression.service';
import { RaceGenerationService } from './services/race-generation.service';
import { CompetitionService } from '../competition/competition.service';
import { RaceStage } from '../common/types/race.types';

/** One heat lane in the fake database. */
interface FakeLane {
  carId: number;
  raceId: number;
  heatId: number;
  raceType: number;
  racerType: string;
  result: number | null;
}

interface LaneWhere {
  raceType: number;
  racerType: string;
  result?: null | { not: null };
}

/**
 * Just enough of Prisma's heatLane queries for createRaceAndHeats: filters
 * by stage and racer type, and optionally by "no result" or "has a result".
 * A race "exists" when it has at least one lane.
 */
function fakePrisma(lanes: FakeLane[]) {
  const matching = (where: LaneWhere) =>
    lanes.filter(
      (l) =>
        l.raceType === where.raceType &&
        l.racerType === where.racerType &&
        (where.result === undefined ||
          (where.result === null ? l.result === null : l.result !== null)),
    );
  return {
    race: {
      findFirst: jest.fn(({ where }: { where: LaneWhere }) => {
        const lane = matching({ ...where, result: undefined })[0];
        return Promise.resolve(lane ? { id: lane.raceId } : null);
      }),
    },
    car: {
      findMany: jest.fn(({ where }: { where: { id: { in: number[] } } }) =>
        Promise.resolve(
          where.id.in.map((id) => ({
            id,
            // Differs from id so a test notices if the wrong one is shown.
            carNumber: id + 10,
            name: `Car ${id}`,
            racer: { name: `Racer ${id}` },
          })),
        ),
      ),
    },
    heatLane: {
      findMany: jest.fn(({ where }: { where: LaneWhere }) =>
        Promise.resolve(matching(where)),
      ),
      findFirst: jest.fn(({ where }: { where: LaneWhere }) =>
        Promise.resolve(matching(where)[0] ?? null),
      ),
    },
  };
}

describe('RaceService', () => {
  let service: RaceService;
  let generator: {
    createNextStageRace: jest.Mock;
    createPreliminaryRace: jest.Mock;
    createPreliminaryRounds: jest.Mock;
    createDeadheatRace: jest.Mock;
    createFinalRunoffRace: jest.Mock;
  };

  /** Builds the service over the given lanes; `advancing` cars move on. */
  async function setup(lanes: FakeLane[], advancing: number) {
    generator = {
      createNextStageRace: jest.fn().mockResolvedValue({ id: 100 }),
      createPreliminaryRace: jest.fn().mockResolvedValue({ id: 200 }),
      createPreliminaryRounds: jest
        .fn()
        .mockResolvedValue([{ id: 300 }, { id: 301 }, { id: 302 }]),
      createDeadheatRace: jest.fn().mockResolvedValue({ id: 101 }),
      createFinalRunoffRace: jest.fn().mockResolvedValue({ id: 102 }),
    };
    // The real progression rules, but with a fixed number of advancing cars
    // so the tests don't depend on car counts or competition config.
    const progression = new RaceProgressionService(
      {} as ConfigService,
      {} as PrismaService,
      {} as CompetitionService,
    );
    jest
      .spyOn(progression, 'calculateAdvancingCount')
      .mockResolvedValue(advancing);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RaceService,
        { provide: PrismaService, useValue: fakePrisma(lanes) },
        { provide: RaceProgressionService, useValue: progression },
        { provide: RaceGenerationService, useValue: generator },
        { provide: CompetitionService, useValue: { getNumLanes: () => 2 } },
      ],
    }).compile();

    service = module.get<RaceService>(RaceService);
  }

  describe('preliminary lane mode (#98)', () => {
    it('keeps one random race unless rotation is asked for', async () => {
      await setup([], 0);
      const race = await service.createRaceAndHeats({
        raceType: RaceStage.PRELIMINARY,
        racerType: 'cub',
      });
      expect(race).toEqual({ id: 200 });
      expect(generator.createPreliminaryRounds).not.toHaveBeenCalled();
    });

    it('builds 3 rotation rounds by default and returns the first', async () => {
      await setup([], 0);
      const race = await service.createRaceAndHeats({
        raceType: RaceStage.PRELIMINARY,
        racerType: 'cub',
        laneMode: 'rotation',
      });
      expect(generator.createPreliminaryRounds).toHaveBeenCalledWith('cub', 3);
      expect(race).toEqual({ id: 300 });
    });

    it('uses the requested number of rounds', async () => {
      await setup([], 0);
      await service.createRaceAndHeats({
        raceType: RaceStage.PRELIMINARY,
        racerType: 'sibling',
        laneMode: 'rotation',
        rounds: 6,
      });
      expect(generator.createPreliminaryRounds).toHaveBeenCalledWith(
        'sibling',
        6,
      );
    });
  });

  const createSemifinal = () =>
    service.createRaceAndHeats({
      raceType: RaceStage.SEMIFINAL,
      racerType: 'cub',
    });

  /** A cub prelim lane in race 1. */
  const prelim = (
    carId: number,
    heatId: number,
    result: number | null,
  ): FakeLane => ({
    carId,
    raceId: 1,
    heatId,
    raceType: RaceStage.PRELIMINARY,
    racerType: 'cub',
    result,
  });

  /** A cub prelim dead-heat lane in race 2. */
  const deadheat = (carId: number, result: number | null): FakeLane => ({
    carId,
    raceId: 2,
    heatId: 0,
    raceType: RaceStage.PRELIM_DEADHEAT,
    racerType: 'cub',
    result,
  });

  describe('advancement with unscored heats (#85)', () => {
    it('refuses with a 400 naming the unscored heats', async () => {
      // Car 4 has no result. Before #85 it totalled 0 and advanced first.
      await setup(
        [
          prelim(1, 0, 1),
          prelim(2, 0, 2),
          prelim(3, 1, 1),
          prelim(4, 1, null),
          prelim(5, 2, null),
          prelim(6, 2, null),
        ],
        2,
      );

      const attempt = createSemifinal();
      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(attempt).rejects.toThrow(
        'Cannot create the semifinal. Heats not fully scored: preliminary race 1 heats 2, 3.',
      );
      expect(generator.createNextStageRace).not.toHaveBeenCalled();
      expect(generator.createDeadheatRace).not.toHaveBeenCalled();
    });

    it('advances when a heat has empty lanes (#86)', async () => {
      // Heat 2 has one car and no row for its empty lane, so it's fully scored.
      await setup([prelim(1, 0, 1), prelim(2, 0, 2), prelim(3, 1, 1)], 2);

      await createSemifinal();

      expect(generator.createNextStageRace).toHaveBeenCalledWith(
        [1, 3],
        RaceStage.SEMIFINAL,
        'cub',
      );
    });

    it('advances the best cars once every heat is scored', async () => {
      await setup(
        [prelim(1, 0, 2), prelim(2, 0, 1), prelim(3, 1, 1), prelim(4, 1, 2)],
        2,
      );

      await createSemifinal();

      expect(generator.createNextStageRace).toHaveBeenCalledWith(
        [2, 3],
        RaceStage.SEMIFINAL,
        'cub',
      );
    });
  });

  describe('dead heats (#85)', () => {
    // Cars 1 and 3 both won their prelim heat; only one semifinal spot.
    const tiedPrelim = [
      prelim(1, 0, 1),
      prelim(2, 0, 2),
      prelim(3, 1, 1),
      prelim(4, 1, 2),
    ];

    it('creates a dead heat for cars tied at the cutoff', async () => {
      await setup(tiedPrelim, 1);

      await createSemifinal();

      expect(generator.createDeadheatRace).toHaveBeenCalledWith(
        [1, 3],
        RaceStage.PRELIM_DEADHEAT,
        'cub',
      );
      expect(generator.createNextStageRace).not.toHaveBeenCalled();
    });

    it('refuses while the dead heat exists but is not scored', async () => {
      // Before #85 the dead heat counted as "has results" as soon as its rows
      // existed, so both tied cars scored 0 and the first one listed advanced.
      await setup([...tiedPrelim, deadheat(1, null), deadheat(3, null)], 1);

      await expect(createSemifinal()).rejects.toThrow(
        'Heats not fully scored: preliminary dead heat race 2 heat 1.',
      );
      expect(generator.createNextStageRace).not.toHaveBeenCalled();
      expect(generator.createDeadheatRace).not.toHaveBeenCalled();
    });

    it('uses the dead heat once it is fully scored', async () => {
      await setup([...tiedPrelim, deadheat(1, 2), deadheat(3, 1)], 1);

      await createSemifinal();

      expect(generator.createNextStageRace).toHaveBeenCalledWith(
        [3],
        RaceStage.SEMIFINAL,
        'cub',
      );
      expect(generator.createDeadheatRace).not.toHaveBeenCalled();
    });
  });

  describe('final run-offs (#87)', () => {
    const createFinal = () =>
      service.createRaceAndHeats({
        raceType: RaceStage.FINAL,
        racerType: 'cub',
      });

    /** A cub final lane in race 3, all in one heat. */
    const final = (carId: number, result: number | null): FakeLane => ({
      carId,
      raceId: 3,
      heatId: 0,
      raceType: RaceStage.FINAL,
      racerType: 'cub',
      result,
    });

    /** A cub final run-off lane. */
    const runoff = (
      raceId: number,
      carId: number,
      result: number | null,
    ): FakeLane => ({
      carId,
      raceId,
      heatId: 0,
      raceType: RaceStage.FINAL_DEADHEAT,
      racerType: 'cub',
      result,
    });

    /** A cub semifinal lane in race 2. */
    const semi = (carId: number, result: number): FakeLane => ({
      carId,
      raceId: 2,
      heatId: 0,
      raceType: RaceStage.SEMIFINAL,
      racerType: 'cub',
      result,
    });

    it('creates the final from the semifinal when there is no final yet', async () => {
      await setup([semi(1, 1), semi(2, 2)], 2);

      await createFinal();

      expect(generator.createNextStageRace).toHaveBeenCalledWith(
        [1, 2],
        RaceStage.FINAL,
        'cub',
      );
      expect(generator.createFinalRunoffRace).not.toHaveBeenCalled();
    });

    it('creates a run-off for every tie in the final', async () => {
      // Two separate ties: cars 1 and 2 for 1st, cars 4 and 5 for 4th.
      await setup(
        [final(1, 1), final(2, 1), final(3, 3), final(4, 4), final(5, 4)],
        6,
      );

      await createFinal();

      expect(generator.createFinalRunoffRace).toHaveBeenCalledWith(
        [
          [1, 2],
          [4, 5],
        ],
        'cub',
      );
      expect(generator.createNextStageRace).not.toHaveBeenCalled();
    });

    it('refuses while the final is not fully scored', async () => {
      await setup([final(1, 1), final(2, null)], 6);

      await expect(createFinal()).rejects.toThrow(
        'Cannot create the final run-off. Heats not fully scored: final race 3 heat 1.',
      );
      expect(generator.createFinalRunoffRace).not.toHaveBeenCalled();
    });

    it('refuses while a run-off is not fully scored', async () => {
      await setup(
        [final(1, 2), final(2, 2), runoff(9, 1, 1), runoff(9, 2, null)],
        6,
      );

      await expect(createFinal()).rejects.toThrow(
        'final run-off race 9 heat 1',
      );
      expect(generator.createFinalRunoffRace).not.toHaveBeenCalled();
    });

    it('refuses with a 400 when the final has no ties left', async () => {
      await setup(
        [
          final(1, 2),
          final(2, 2),
          final(3, 3),
          runoff(9, 1, 2),
          runoff(9, 2, 1),
        ],
        6,
      );

      const attempt = createFinal();
      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(attempt).rejects.toThrow('no run-off is needed');
      expect(generator.createFinalRunoffRace).not.toHaveBeenCalled();
    });

    it('creates another run-off when the first one tied', async () => {
      await setup(
        [final(1, 2), final(2, 2), runoff(9, 1, 1), runoff(9, 2, 1)],
        6,
      );

      await createFinal();

      expect(generator.createFinalRunoffRace).toHaveBeenCalledWith(
        [[1, 2]],
        'cub',
      );
    });

    describe('final status', () => {
      const status = () => service.getFinalStatus('cub');

      it('reports no final before one exists', async () => {
        await setup([semi(1, 1)], 6);
        expect(await status()).toEqual({
          nextStep: 'no-final',
          ties: [],
          runoffHeats: [],
        });
      });

      it('asks for the final to be scored before reporting ties', async () => {
        await setup([final(1, 1), final(2, null)], 6);
        expect(await status()).toMatchObject({
          nextStep: 'score-final',
          ties: [],
        });
      });

      it('asks for a run-off and names the tied cars and places', async () => {
        await setup(
          [final(1, 1), final(2, 1), final(3, 3), final(4, 4), final(5, 4)],
          6,
        );
        expect(await status()).toEqual({
          nextStep: 'create-runoff',
          ties: [
            {
              fromPlace: 1,
              toPlace: 2,
              cars: [
                {
                  carId: 1,
                  carNumber: 11,
                  carName: 'Car 1',
                  racerName: 'Racer 1',
                },
                {
                  carId: 2,
                  carNumber: 12,
                  carName: 'Car 2',
                  racerName: 'Racer 2',
                },
              ],
            },
            {
              fromPlace: 4,
              toPlace: 5,
              cars: [
                {
                  carId: 4,
                  carNumber: 14,
                  carName: 'Car 4',
                  racerName: 'Racer 4',
                },
                {
                  carId: 5,
                  carNumber: 15,
                  carName: 'Car 5',
                  racerName: 'Racer 5',
                },
              ],
            },
          ],
          runoffHeats: [],
        });
      });

      it('asks for the run-off to be scored and says which places it decides', async () => {
        await setup(
          [final(1, 2), final(2, 2), runoff(9, 1, null), runoff(9, 2, null)],
          6,
        );
        expect(await status()).toMatchObject({
          nextStep: 'score-runoff',
          runoffHeats: [{ raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 }],
        });
      });

      it('is done once the run-off breaks every tie', async () => {
        await setup(
          [final(1, 2), final(2, 2), runoff(9, 1, 2), runoff(9, 2, 1)],
          6,
        );
        expect(await status()).toEqual({
          nextStep: 'done',
          ties: [],
          runoffHeats: [{ raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 }],
        });
      });
    });
  });
});

describe('RaceService.saveHeatResults (#88)', () => {
  /** Lanes 11-13 make up heat 0 of race 1. */
  function setup(transaction: jest.Mock) {
    const prisma = {
      heatLane: {
        findMany: jest.fn(({ where }: { where: { heatId: number } }) =>
          Promise.resolve(
            where.heatId === 0 ? [{ id: 11 }, { id: 12 }, { id: 13 }] : [],
          ),
        ),
        update: jest.fn((args: unknown) => args),
      },
      competitionConfig: { findUnique: jest.fn() },
      $transaction: transaction,
    };
    const service = new RaceService(
      prisma as unknown as PrismaService,
      {} as RaceProgressionService,
      {} as RaceGenerationService,
      {} as CompetitionService,
    );
    return { service, prisma };
  }

  const valid = [
    { laneId: 11, result: 3 },
    { laneId: 12, result: 1 },
    { laneId: 13, result: 2 },
  ];

  it('writes every lane in one transaction', async () => {
    const transaction = jest.fn().mockResolvedValue([]);
    const { service, prisma } = setup(transaction);

    await service.saveHeatResults(1, 0, valid);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect((transaction.mock.calls[0] as unknown[])[0]).toEqual([
      { where: { id: 11 }, data: { result: 3 } },
      { where: { id: 12 }, data: { result: 1 } },
      { where: { id: 13 }, data: { result: 2 } },
    ]);
    expect(prisma.heatLane.update).toHaveBeenCalledTimes(3);
  });

  it('writes nothing and returns a 400 for duplicate places', async () => {
    const transaction = jest.fn();
    const { service } = setup(transaction);

    await expect(
      service.saveHeatResults(1, 0, [
        { laneId: 11, result: 1 },
        { laneId: 12, result: 1 },
        { laneId: 13, result: 2 },
      ]),
    ).rejects.toThrow(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('passes on a failed write so the scorer is told', async () => {
    const transaction = jest.fn().mockRejectedValue(new Error('connection'));
    const { service } = setup(transaction);

    await expect(service.saveHeatResults(1, 0, valid)).rejects.toThrow(
      'connection',
    );
  });

  it('returns null for a heat that does not exist', async () => {
    const transaction = jest.fn();
    const { service } = setup(transaction);

    expect(await service.saveHeatResults(1, 5, valid)).toBeNull();
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('RaceService.remove (#94)', () => {
  /** Race 5 is a preliminary; `later` is what findRacesBuiltFrom finds. */
  function setup(race: object | null, later: object[]) {
    const prisma = {
      race: {
        findUnique: jest.fn().mockResolvedValue(race),
        findMany: jest.fn().mockResolvedValue(later),
        delete: jest.fn((args: unknown) => ({ deleted: args })),
      },
      heatLane: { deleteMany: jest.fn((args: unknown) => ({ many: args })) },
      $transaction: jest.fn((ops: unknown[]) => Promise.resolve(ops)),
    };
    const progression = {
      getStagesBuiltFrom: jest.fn().mockReturnValue([RaceStage.SEMIFINAL]),
    };
    const service = new RaceService(
      prisma as unknown as PrismaService,
      progression as unknown as RaceProgressionService,
      {} as RaceGenerationService,
      {} as CompetitionService,
    );
    return { service, prisma };
  }

  const preliminary = {
    id: 5,
    raceType: RaceStage.PRELIMINARY,
    racerType: 'scout',
  };

  it('returns null when the race does not exist', async () => {
    const { service, prisma } = setup(null, []);
    await expect(service.remove(99)).resolves.toBeNull();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses while a later race was built from it, deleting nothing', async () => {
    const { service, prisma } = setup(preliminary, [
      { id: 8, raceName: 'Semifinal' },
    ]);
    await expect(service.remove(5)).rejects.toThrow(ConflictException);
    await expect(service.remove(5)).rejects.toThrow(/race 8 \(Semifinal\)/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.race.delete).not.toHaveBeenCalled();
  });

  it('deletes the heats and the race together when nothing depends on it', async () => {
    const { service, prisma } = setup(preliminary, []);
    await service.remove(5);
    expect(prisma.heatLane.deleteMany).toHaveBeenCalledWith({
      where: { raceId: 5 },
    });
    expect(prisma.race.delete).toHaveBeenCalledWith({ where: { id: 5 } });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});

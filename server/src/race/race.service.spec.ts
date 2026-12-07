import { BadRequestException } from '@nestjs/common';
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
  blank?: boolean;
}

interface LaneWhere {
  raceType: number;
  racerType: string;
  result?: null;
  car?: { name: { not: string } };
}

/**
 * Just enough of Prisma's heatLane queries for createRaceAndHeats: filters
 * by stage and racer type, and optionally by "no result" and "not blank".
 */
function fakePrisma(lanes: FakeLane[]) {
  const matching = (where: LaneWhere) =>
    lanes.filter(
      (l) =>
        l.raceType === where.raceType &&
        l.racerType === where.racerType &&
        (where.result !== null || l.result === null) &&
        (!where.car || !l.blank),
    );
  return {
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
    createDeadheatRace: jest.Mock;
  };

  /** Builds the service over the given lanes; `advancing` cars move on. */
  async function setup(lanes: FakeLane[], advancing: number) {
    generator = {
      createNextStageRace: jest.fn().mockResolvedValue({ id: 100 }),
      createDeadheatRace: jest.fn().mockResolvedValue({ id: 101 }),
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
    blank = false,
  ): FakeLane => ({
    carId,
    raceId: 1,
    heatId,
    raceType: RaceStage.PRELIMINARY,
    racerType: 'cub',
    result,
    blank,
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

    it('ignores unscored blank filler lanes', async () => {
      await setup(
        [
          prelim(1, 0, 1),
          prelim(2, 0, 2),
          prelim(3, 1, 1),
          prelim(99, 1, null, true),
        ],
        2,
      );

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
});

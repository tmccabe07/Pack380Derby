import { ConfigService } from '@nestjs/config';
import { RaceProgressionService } from './race-progression.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';

/** Totals in car order: car 1 scored scores[0], car 2 scored scores[1]... */
function results(scores: number[]) {
  return scores.map((totalScore, i) => ({ carId: i + 1, totalScore }));
}

describe('RaceProgressionService.determineAdvancingResults', () => {
  // determineAdvancingResults uses none of the injected services.
  const service = new RaceProgressionService(
    {} as ConfigService,
    {} as PrismaService,
    {} as CompetitionService,
  );
  const advance = (scores: number[], spots: number) =>
    service.determineAdvancingResults(results(scores), spots);

  // A dead heat is only needed when tied cars span the cutoff (#87).
  describe('dead heats', () => {
    it('creates none for a tie whose cars all fit above the cutoff', () => {
      // 4 spots: cars on 3 and 3 both advance.
      expect(advance([1, 2, 3, 3, 5], 4)).toEqual({
        advancing: [1, 2, 3, 4],
        needsTiebreaker: false,
        tiedCarIds: [],
      });
    });

    it('creates none for a tie entirely above the cutoff', () => {
      expect(advance([1, 1, 2, 3, 5, 6], 4)).toEqual({
        advancing: [1, 2, 3, 4],
        needsTiebreaker: false,
        tiedCarIds: [],
      });
    });

    it('creates none for a tie entirely below the cutoff', () => {
      expect(advance([1, 2, 3, 4, 6, 6], 4)).toEqual({
        advancing: [1, 2, 3, 4],
        needsTiebreaker: false,
        tiedCarIds: [],
      });
    });

    it('creates one for just the tied cars when the tie spans the cutoff', () => {
      // 4 spots: three cars advance, two cars on 4 compete for the last spot.
      expect(advance([1, 2, 3, 4, 4], 4)).toEqual({
        advancing: [1, 2, 3],
        needsTiebreaker: true,
        tiedCarIds: [4, 5],
      });
    });

    it('includes every tied car when more are tied than there are spots', () => {
      expect(advance([1, 3, 3, 3, 3, 6], 2)).toEqual({
        advancing: [1],
        needsTiebreaker: true,
        tiedCarIds: [2, 3, 4, 5],
      });
    });

    it('creates none when every car fits', () => {
      // A 6-car division on 6 lanes: everyone advances, ties or not.
      expect(advance([3, 3, 3, 3, 3, 3], 6)).toEqual({
        advancing: [1, 2, 3, 4, 5, 6],
        needsTiebreaker: false,
        tiedCarIds: [],
      });
    });
  });

  it('returns nothing for no results', () => {
    expect(advance([], 4)).toEqual({
      advancing: [],
      needsTiebreaker: false,
      tiedCarIds: [],
    });
  });
});

describe('RaceProgressionService stages', () => {
  const service = new RaceProgressionService(
    {} as ConfigService,
    {} as PrismaService,
    {} as CompetitionService,
  );

  it('breaks final ties with a final run-off', () => {
    expect(service.getDeadheatStage(RaceStage.FINAL)).toBe(
      RaceStage.FINAL_DEADHEAT,
    );
    expect(service.getNextStage(RaceStage.FINAL_DEADHEAT)).toBeNull();
  });

  it('still creates the final from the semifinal', () => {
    expect(service.getPreviousStage(RaceStage.FINAL)).toBe(RaceStage.SEMIFINAL);
  });

  // Used to warn a scorer that a later race was already built from a heat (#88).
  it.each([
    [RaceStage.PRELIMINARY, [RaceStage.SEMIFINAL, RaceStage.PRELIM_DEADHEAT]],
    [
      RaceStage.PRELIM_DEADHEAT,
      [RaceStage.SEMIFINAL, RaceStage.PRELIM_DEADHEAT],
    ],
    [RaceStage.SEMIFINAL, [RaceStage.FINAL, RaceStage.SEMI_DEADHEAT]],
    [RaceStage.FINAL, [RaceStage.FINAL_DEADHEAT]],
    [RaceStage.FINAL_DEADHEAT, [RaceStage.FINAL_DEADHEAT]],
  ])('lists the stages built from stage %i', (stage, built) => {
    expect(service.getStagesBuiltFrom(stage)).toEqual(built);
  });
});

// How many cars a stage takes from the stage before it (#78).
describe('RaceProgressionService.calculateAdvancingCount', () => {
  const LANES = 6;

  /** A service whose division has `totalCars` cars, with the given multipliers. */
  function setup(totalCars: number, semifinal = 2, final = 1) {
    const count = jest.fn().mockResolvedValue(totalCars);
    const get = jest.fn((_key: string, fallback: number) => fallback);
    const service = new RaceProgressionService(
      { get } as unknown as ConfigService,
      { car: { count } } as unknown as PrismaService,
      {
        getSemifinalMultiplier: () => semifinal,
        getFinalMultiplier: () => final,
      } as unknown as CompetitionService,
    );
    return { service, count };
  }

  it('fills whole heats for the preliminary', async () => {
    const { service } = setup(14);
    // 14 cars need 3 heats of 6.
    await expect(
      service.calculateAdvancingCount(
        RaceStage.PRELIMINARY,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(18);
  });

  it('takes lanes x semifinal multiplier into the semifinal', async () => {
    const { service } = setup(30);
    await expect(
      service.calculateAdvancingCount(
        RaceStage.SEMIFINAL,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(12);
  });

  it('takes lanes x final multiplier into the final', async () => {
    const { service } = setup(30);
    await expect(
      service.calculateAdvancingCount(RaceStage.FINAL, LANES, RacerType.CUB),
    ).resolves.toBe(6);
  });

  it('follows the configured multipliers', async () => {
    const { service } = setup(40, 3, 2);
    await expect(
      service.calculateAdvancingCount(
        RaceStage.SEMIFINAL,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(18);
    await expect(
      service.calculateAdvancingCount(RaceStage.FINAL, LANES, RacerType.CUB),
    ).resolves.toBe(12);
  });

  // A small division would otherwise advance everyone, making the round pointless.
  it.each([
    [12, 'exactly lanes x multiplier'],
    [8, 'fewer than lanes x multiplier'],
  ])(
    'takes one heat into the semifinal when the division has %i cars (%s)',
    async (totalCars) => {
      const { service } = setup(totalCars);
      await expect(
        service.calculateAdvancingCount(
          RaceStage.SEMIFINAL,
          LANES,
          RacerType.CUB,
        ),
      ).resolves.toBe(LANES);
    },
  );

  it('takes two heats into the semifinal once the division is one car larger', async () => {
    const { service } = setup(13);
    await expect(
      service.calculateAdvancingCount(
        RaceStage.SEMIFINAL,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(12);
  });

  // A dead heat settles who fills the next stage, so it uses that stage's size.
  it('sizes a preliminary dead heat like the semifinal and a semifinal dead heat like the final', async () => {
    const { service } = setup(40, 3, 2);
    await expect(
      service.calculateAdvancingCount(
        RaceStage.PRELIM_DEADHEAT,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(18);
    await expect(
      service.calculateAdvancingCount(
        RaceStage.SEMI_DEADHEAT,
        LANES,
        RacerType.CUB,
      ),
    ).resolves.toBe(12);
  });

  it('follows the track when fewer lanes are in use', async () => {
    const { service } = setup(30);
    await expect(
      service.calculateAdvancingCount(RaceStage.SEMIFINAL, 4, RacerType.CUB),
    ).resolves.toBe(8);
  });

  it('counts every scout rank as the cub division', async () => {
    const { service, count } = setup(30);
    await service.calculateAdvancingCount(
      RaceStage.SEMIFINAL,
      LANES,
      RacerType.CUB,
    );
    expect(count).toHaveBeenCalledWith({
      where: {
        racer: {
          racerType: { notIn: [RacerType.SIBLING, RacerType.ADULT] },
        },
      },
    });
  });

  it.each([RacerType.SIBLING, RacerType.ADULT])(
    'counts only %s cars for that division',
    async (racerType) => {
      const { service, count } = setup(5);
      await service.calculateAdvancingCount(
        RaceStage.SEMIFINAL,
        LANES,
        racerType,
      );
      expect(count).toHaveBeenCalledWith({
        where: { racer: { racerType: { equals: racerType } } },
      });
    },
  );

  it('rejects a stage it does not know', async () => {
    const { service } = setup(30);
    await expect(
      service.calculateAdvancingCount(999 as RaceStage, LANES, RacerType.CUB),
    ).rejects.toThrow('Invalid race stage: 999');
  });
});

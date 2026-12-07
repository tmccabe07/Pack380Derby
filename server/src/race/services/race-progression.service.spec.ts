import { ConfigService } from '@nestjs/config';
import { RaceProgressionService } from './race-progression.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage } from '../../common/types/race.types';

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

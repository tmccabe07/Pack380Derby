import { RaceStage } from '../../common/types/race.types';
import { pickBestOfTheRest, ScoredLane } from './best-of-the-rest';

const lane = (
  carId: number,
  raceType: RaceStage,
  result: number,
): ScoredLane => ({ carId, raceType, result });

describe('pickBestOfTheRest', () => {
  it('returns nothing when there are no lanes', () => {
    expect(pickBestOfTheRest([])).toEqual([]);
  });

  it('prefers the car that got furthest', () => {
    const lanes = [
      lane(1, RaceStage.PRELIMINARY, 1),
      lane(2, RaceStage.PRELIMINARY, 2),
      lane(2, RaceStage.SEMIFINAL, 4),
    ];
    expect(pickBestOfTheRest(lanes)).toEqual([
      { carId: 2, raceType: RaceStage.SEMIFINAL, totalPlace: 400 },
    ]);
  });

  it('uses only the furthest stage for the total', () => {
    const lanes = [
      lane(1, RaceStage.PRELIMINARY, 1),
      lane(1, RaceStage.PRELIMINARY, 1),
      lane(1, RaceStage.SEMIFINAL, 3),
    ];
    expect(pickBestOfTheRest(lanes)[0].totalPlace).toBe(300);
  });

  // #116
  describe('dead heats (#116)', () => {
    it('picks a semifinalist over a car that lost the preliminary dead heat', () => {
      const lanes = [
        // Car 1 lost the preliminary dead heat, with a great prelim total.
        lane(1, RaceStage.PRELIMINARY, 1),
        lane(1, RaceStage.PRELIM_DEADHEAT, 4),
        // Car 2 reached the semifinal.
        lane(2, RaceStage.PRELIMINARY, 3),
        lane(2, RaceStage.SEMIFINAL, 4),
      ];
      expect(pickBestOfTheRest(lanes)).toEqual([
        { carId: 2, raceType: RaceStage.SEMIFINAL, totalPlace: 400 },
      ]);
    });

    it('treats a preliminary dead-heat loser as finishing at the preliminary stage', () => {
      const lanes = [
        lane(1, RaceStage.PRELIMINARY, 2),
        lane(1, RaceStage.PRELIM_DEADHEAT, 3),
        lane(2, RaceStage.PRELIMINARY, 1),
      ];
      // Car 2 has the better preliminary total, and the dead heat doesn't
      // change that: it only separates cars tied on that total.
      expect(pickBestOfTheRest(lanes)).toEqual([
        { carId: 2, raceType: RaceStage.PRELIMINARY, totalPlace: 100 },
      ]);
    });

    it('ranks a semifinal dead-heat loser at the semifinal, by its semifinal total', () => {
      const lanes = [
        lane(1, RaceStage.SEMIFINAL, 3),
        lane(1, RaceStage.SEMI_DEADHEAT, 1),
        lane(2, RaceStage.SEMIFINAL, 2),
      ];
      expect(pickBestOfTheRest(lanes)).toEqual([
        { carId: 2, raceType: RaceStage.SEMIFINAL, totalPlace: 200 },
      ]);
    });

    it('separates cars tied on the stage total by their dead-heat place', () => {
      const lanes = [
        lane(1, RaceStage.PRELIMINARY, 3),
        lane(1, RaceStage.PRELIM_DEADHEAT, 3),
        lane(2, RaceStage.PRELIMINARY, 3),
        lane(2, RaceStage.PRELIM_DEADHEAT, 2),
        lane(3, RaceStage.PRELIMINARY, 3),
        lane(3, RaceStage.PRELIM_DEADHEAT, 4),
      ];
      expect(pickBestOfTheRest(lanes)).toEqual([
        { carId: 2, raceType: RaceStage.PRELIMINARY, totalPlace: 300 },
      ]);
    });

    it('returns every car still tied after the dead heat', () => {
      const lanes = [
        lane(1, RaceStage.PRELIMINARY, 3),
        lane(1, RaceStage.PRELIM_DEADHEAT, 2),
        lane(2, RaceStage.PRELIMINARY, 3),
        lane(2, RaceStage.PRELIM_DEADHEAT, 2),
      ];
      expect(pickBestOfTheRest(lanes).map((r) => r.carId)).toEqual([1, 2]);
    });

    it('does not let a dead-heat total change which car leads on the stage total', () => {
      const lanes = [
        lane(1, RaceStage.PRELIMINARY, 2),
        lane(1, RaceStage.PRELIM_DEADHEAT, 4),
        lane(2, RaceStage.PRELIMINARY, 3),
        lane(2, RaceStage.PRELIM_DEADHEAT, 1),
      ];
      expect(pickBestOfTheRest(lanes).map((r) => r.carId)).toEqual([1]);
    });
  });

  it('returns every car tied on stage and total when none raced a dead heat', () => {
    const lanes = [
      lane(1, RaceStage.PRELIMINARY, 2),
      lane(2, RaceStage.PRELIMINARY, 2),
    ];
    expect(pickBestOfTheRest(lanes).map((r) => r.carId)).toEqual([1, 2]);
  });

  it('ignores lanes with an unknown stage', () => {
    const lanes = [
      lane(1, RaceStage.PRELIMINARY, 2),
      { carId: 2, raceType: 99, result: 1 },
    ];
    expect(pickBestOfTheRest(lanes).map((r) => r.carId)).toEqual([1]);
  });
});

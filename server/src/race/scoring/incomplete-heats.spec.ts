import { RaceStage } from '../../common/types/race.types';
import {
  describeIncompleteHeats,
  findIncompleteHeats,
} from './incomplete-heats';

describe('findIncompleteHeats', () => {
  it('returns nothing when every lane has a place', () => {
    expect(
      findIncompleteHeats([
        { raceId: 1, heatId: 0, result: 1 },
        { raceId: 1, heatId: 0, result: 2 },
      ]),
    ).toEqual([]);
  });

  it('lists each heat with a missing result once, in race then heat order', () => {
    expect(
      findIncompleteHeats([
        { raceId: 2, heatId: 0, result: null },
        { raceId: 1, heatId: 4, result: null },
        { raceId: 1, heatId: 4, result: null },
        { raceId: 1, heatId: 1, result: 3 },
        { raceId: 1, heatId: 1, result: null },
      ]),
    ).toEqual([
      { raceId: 1, heatId: 1 },
      { raceId: 1, heatId: 4 },
      { raceId: 2, heatId: 0 },
    ]);
  });
});

describe('describeIncompleteHeats', () => {
  it('names the heats using the 1-based numbers shown in the app', () => {
    expect(
      describeIncompleteHeats(RaceStage.SEMIFINAL, [
        {
          stage: RaceStage.PRELIMINARY,
          heats: [
            { raceId: 12, heatId: 1 },
            { raceId: 12, heatId: 4 },
          ],
        },
      ]),
    ).toBe(
      'Cannot create the semifinal. Heats not fully scored: preliminary race 12 heats 2, 5. Enter a place for every lane first.',
    );
  });

  it('includes an unscored dead heat alongside its stage', () => {
    expect(
      describeIncompleteHeats(RaceStage.FINAL, [
        { stage: RaceStage.SEMIFINAL, heats: [{ raceId: 3, heatId: 0 }] },
        { stage: RaceStage.SEMI_DEADHEAT, heats: [{ raceId: 4, heatId: 0 }] },
      ]),
    ).toBe(
      'Cannot create the final. Heats not fully scored: semifinal race 3 heat 1; semifinal dead heat race 4 heat 1. Enter a place for every lane first.',
    );
  });
});

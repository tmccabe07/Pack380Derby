import { checkHeatResults, nextUnscoredHeat } from './heat-results';

describe('checkHeatResults', () => {
  const lanes = [11, 12, 13];

  it('accepts one distinct place per car', () => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 2 },
        { laneId: 12, result: 3 },
        { laneId: 13, result: 1 },
      ]),
    ).toBeNull();
  });

  it('rejects a duplicate place', () => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 1 },
        { laneId: 12, result: 1 },
        { laneId: 13, result: 2 },
      ]),
    ).toBe("Two cars can't both be in place 1.");
  });

  it.each([0, 4, -1, 1.5])('rejects place %p in a 3-car heat', (bad) => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 1 },
        { laneId: 12, result: 2 },
        { laneId: 13, result: bad },
      ]),
    ).toBe('Places must be from 1 to 3.');
  });

  it('rejects a heat with a car left out', () => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 1 },
        { laneId: 12, result: 2 },
      ]),
    ).toBe('Enter a place for every car in the heat.');
  });

  it('rejects a lane from another heat', () => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 1 },
        { laneId: 12, result: 2 },
        { laneId: 99, result: 3 },
      ]),
    ).toBe('Lane 99 is not part of this heat.');
  });

  it('rejects the same lane twice', () => {
    expect(
      checkHeatResults(lanes, [
        { laneId: 11, result: 1 },
        { laneId: 11, result: 2 },
        { laneId: 12, result: 3 },
      ]),
    ).toBe('Lane 11 was sent more than once.');
  });
});

describe('nextUnscoredHeat', () => {
  const unscored = [
    { raceId: 1, heatId: 0 },
    { raceId: 1, heatId: 3 },
    { raceId: 2, heatId: 1 },
  ];

  it('picks the next unscored heat in the same race', () => {
    expect(nextUnscoredHeat(unscored, { raceId: 1, heatId: 1 })).toEqual({
      raceId: 1,
      heatId: 3,
    });
  });

  it('moves on to the next race', () => {
    expect(nextUnscoredHeat(unscored, { raceId: 1, heatId: 3 })).toEqual({
      raceId: 2,
      heatId: 1,
    });
  });

  it('goes back to a skipped heat once the later ones are done', () => {
    expect(nextUnscoredHeat(unscored, { raceId: 2, heatId: 1 })).toEqual({
      raceId: 1,
      heatId: 0,
    });
  });

  it('returns null when only the current heat is left', () => {
    expect(
      nextUnscoredHeat([{ raceId: 2, heatId: 1 }], { raceId: 2, heatId: 1 }),
    ).toBeNull();
  });

  it('returns null when everything is scored', () => {
    expect(nextUnscoredHeat([], { raceId: 1, heatId: 0 })).toBeNull();
  });
});

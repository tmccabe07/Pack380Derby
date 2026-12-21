import {
  findUnbrokenTies,
  groupRunoffLanes,
  orderFinalStandings,
  RunoffRace,
  runoffHeatPlaces,
} from './final-standings';

/** Final totals keyed by car ID, e.g. { 1: 4, 2: 7 }. */
function totals(scores: Record<number, number>) {
  return Object.entries(scores).map(([carId, totalScore]) => ({
    carId: Number(carId),
    totalScore,
  }));
}

function runoff(raceId: number, scores: Record<number, number>): RunoffRace {
  return { raceId, results: totals(scores) };
}

describe('orderFinalStandings', () => {
  it('gives every car its own place when there are no ties', () => {
    expect(orderFinalStandings(totals({ 1: 3, 2: 1, 3: 2 }), [])).toEqual([
      { place: 1, carIds: [2] },
      { place: 2, carIds: [3] },
      { place: 3, carIds: [1] },
    ]);
  });

  it('puts tied cars in one shared place and skips the next place', () => {
    // [1,2,3,3,5]: two cars tied for 3rd, the next car is 5th.
    const standings = orderFinalStandings(
      totals({ 1: 1, 2: 2, 3: 3, 4: 3, 5: 5 }),
      [],
    );
    expect(standings).toEqual([
      { place: 1, carIds: [1] },
      { place: 2, carIds: [2] },
      { place: 3, carIds: [3, 4] },
      { place: 5, carIds: [5] },
    ]);
  });

  it('uses the run-off to order cars tied in the final', () => {
    const standings = orderFinalStandings(totals({ 1: 1, 2: 2, 3: 3, 4: 3 }), [
      runoff(9, { 3: 2, 4: 1 }),
    ]);
    expect(standings).toEqual([
      { place: 1, carIds: [1] },
      { place: 2, carIds: [2] },
      { place: 3, carIds: [4] },
      { place: 4, carIds: [3] },
    ]);
  });

  it('never lets a run-off move a car past one with a better final total', () => {
    // Car 2 wins its run-off outright but was behind car 1 in the final.
    const standings = orderFinalStandings(totals({ 1: 2, 2: 5, 3: 5 }), [
      runoff(9, { 2: 1, 3: 2 }),
    ]);
    expect(standings.map((s) => s.carIds)).toEqual([[1], [2], [3]]);
  });

  it('breaks several separate ties from one run-off race', () => {
    // Tied for 1st (cars 1, 2) and for 4th (cars 4, 5) in the same run-off.
    const standings = orderFinalStandings(
      totals({ 1: 2, 2: 2, 3: 4, 4: 6, 5: 6 }),
      [runoff(9, { 1: 2, 2: 1, 4: 1, 5: 2 })],
    );
    expect(standings.map((s) => s.carIds)).toEqual([[2], [1], [3], [4], [5]]);
  });

  it('uses a second run-off when the first one tied', () => {
    const final = totals({ 1: 3, 2: 3 });
    const first = runoff(9, { 1: 1, 2: 1 });
    expect(orderFinalStandings(final, [first])[0].carIds).toEqual([1, 2]);

    const second = runoff(10, { 1: 2, 2: 1 });
    // Run-offs are applied oldest first regardless of the order given.
    expect(
      orderFinalStandings(final, [second, first]).map((s) => s.carIds),
    ).toEqual([[2], [1]]);
  });

  it('partly breaks a three-way tie and leaves the rest tied', () => {
    const standings = orderFinalStandings(totals({ 1: 3, 2: 3, 3: 3 }), [
      runoff(9, { 1: 1, 2: 2, 3: 2 }),
    ]);
    expect(standings).toEqual([
      { place: 1, carIds: [1] },
      { place: 2, carIds: [2, 3] },
    ]);
  });

  it('returns nothing for an empty final', () => {
    expect(orderFinalStandings([], [])).toEqual([]);
  });
});

describe('findUnbrokenTies', () => {
  it('finds every tie in the final, not only podium places', () => {
    // Ties for 1st and for 5th.
    expect(
      findUnbrokenTies(totals({ 1: 2, 2: 2, 3: 3, 4: 4, 5: 6, 6: 6 }), []),
    ).toEqual([
      [1, 2],
      [5, 6],
    ]);
  });

  it('finds no ties when every car has a different total', () => {
    expect(findUnbrokenTies(totals({ 1: 1, 2: 2, 3: 3 }), [])).toEqual([]);
  });

  it('finds no ties once a run-off has broken them', () => {
    expect(
      findUnbrokenTies(totals({ 1: 3, 2: 3 }), [runoff(9, { 1: 2, 2: 1 })]),
    ).toEqual([]);
  });

  it('still reports a tie the run-off did not break', () => {
    expect(
      findUnbrokenTies(totals({ 1: 3, 2: 3 }), [runoff(9, { 1: 1, 2: 1 })]),
    ).toEqual([[1, 2]]);
  });
});

describe('groupRunoffLanes', () => {
  it('totals lanes per car within each run-off race', () => {
    const races = groupRunoffLanes([
      { raceId: 9, carId: 1, result: 1 },
      { raceId: 9, carId: 2, result: 2 },
      { raceId: 10, carId: 1, result: 2 },
      { raceId: 10, carId: 1, result: 1 },
    ]);
    expect(races).toEqual([
      {
        raceId: 9,
        results: [
          { carId: 1, totalScore: 1 },
          { carId: 2, totalScore: 2 },
        ],
      },
      { raceId: 10, results: [{ carId: 1, totalScore: 3 }] },
    ]);
  });

  it('skips unscored lanes so those cars stay tied', () => {
    const races = groupRunoffLanes([
      { raceId: 9, carId: 1, result: 1 },
      { raceId: 9, carId: 2, result: null },
    ]);
    expect(findUnbrokenTies(totals({ 1: 3, 2: 3 }), races)).toEqual([[1, 2]]);
  });
});

describe('runoffHeatPlaces', () => {
  const lane = (raceId: number, heatId: number, carId: number) => ({
    raceId,
    heatId,
    carId,
  });

  it('labels each run-off heat with the places its tied cars share', () => {
    // Two heats of 3 in the final: pairs tied for 1st, 3rd and 5th.
    const final = totals({ 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 });
    const lanes = [
      lane(9, 0, 1),
      lane(9, 0, 2),
      lane(9, 1, 3),
      lane(9, 1, 4),
      lane(9, 2, 5),
      lane(9, 2, 6),
    ];
    expect(runoffHeatPlaces(final, [], lanes)).toEqual([
      { raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 },
      { raceId: 9, heatId: 1, fromPlace: 3, toPlace: 4 },
      { raceId: 9, heatId: 2, fromPlace: 5, toPlace: 6 },
    ]);
  });

  it('keeps the labels once the run-off is scored', () => {
    const final = totals({ 1: 1, 2: 1 });
    const scored = [runoff(9, { 1: 2, 2: 1 })];
    expect(runoffHeatPlaces(final, scored, [lane(9, 0, 1)])).toEqual([
      { raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 },
    ]);
  });

  it('labels a second run-off by the places still tied after the first', () => {
    // Three-way tie for 3rd; the first run-off settles 3rd, cars 4 and 5
    // stay tied and race again for places 4-5.
    const final = totals({ 1: 1, 2: 2, 3: 3, 4: 3, 5: 3 });
    const first = runoff(9, { 3: 1, 4: 2, 5: 2 });
    expect(runoffHeatPlaces(final, [first], [lane(10, 0, 4)])).toEqual([
      { raceId: 10, heatId: 0, fromPlace: 4, toPlace: 5 },
    ]);
  });
});

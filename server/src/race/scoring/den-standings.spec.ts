import { computeTeamStandings, packPositions, parseDen } from './den-standings';
import type { TeamLane } from './den-standings';

const PRELIM = 10;
const SEMI = 20;
const FINAL = 30;
const SEMI_DEADHEAT = 50;
const RUNOFF = 60;

const NONE = { semifinal: false, final: false };
const ALL = { semifinal: true, final: true };

const DEN: Record<number, [string | null, string]> = {
  1: ['1', 'wolf'],
  2: ['Den 1', 'wolf'],
  3: ['2', 'bear'],
  4: ['2', 'bear'],
  5: [null, 'lion'],
};

function lane(
  carId: number,
  raceType: number,
  result: number,
  raceId = raceType,
): TeamLane {
  const [den, rank] = DEN[carId];
  return { carId, raceId, raceType, result, den, rank };
}

const ROSTER = Object.entries(DEN).map(([carId, [den, rank]]) => ({
  carId: Number(carId),
  den,
  rank,
}));

// Preliminary averages: car 1 = 1, car 2 = 2, car 3 = 3, car 4 = 4.
const prelims = [1, 2, 3, 4].flatMap((carId) => [
  lane(carId, PRELIM, carId),
  lane(carId, PRELIM, carId),
]);

describe('packPositions', () => {
  it('orders by average preliminary place, so fewer runs is no advantage', () => {
    const positions = packPositions([...prelims, lane(5, PRELIM, 3)], NONE);
    expect([...positions]).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [5, 3],
      [4, 5],
    ]);
  });

  it('puts finalists first, then semifinalists, then the rest', () => {
    const positions = packPositions(
      [
        ...prelims,
        lane(2, SEMI, 2),
        lane(3, SEMI, 1),
        lane(4, SEMI, 3),
        lane(4, FINAL, 1),
        lane(3, FINAL, 2),
      ],
      ALL,
    );
    expect(positions.get(4)).toBe(1);
    expect(positions.get(3)).toBe(2);
    expect(positions.get(2)).toBe(3);
    expect(positions.get(1)).toBe(4);
  });

  it('ignores rounds that are not included', () => {
    const lanes = [...prelims, lane(4, SEMI, 1), lane(4, FINAL, 1)];
    expect(packPositions(lanes, NONE).get(4)).toBe(4);
  });

  it('breaks a tied final with the run-off', () => {
    const positions = packPositions(
      [
        ...prelims,
        lane(1, FINAL, 1),
        lane(2, FINAL, 1),
        lane(1, RUNOFF, 2),
        lane(2, RUNOFF, 1),
      ],
      ALL,
    );
    expect(positions.get(2)).toBe(1);
    expect(positions.get(1)).toBe(2);
  });

  it('breaks a tied semifinal with its dead heat', () => {
    const positions = packPositions(
      [
        lane(1, SEMI, 1),
        lane(2, SEMI, 1),
        lane(1, SEMI_DEADHEAT, 2),
        lane(2, SEMI_DEADHEAT, 1),
      ],
      ALL,
    );
    expect(positions.get(2)).toBe(1);
    expect(positions.get(1)).toBe(2);
  });
});

describe('parseDen', () => {
  it.each(['5', 'Den 5', ' den#5 ', '05'])('reads "%s" as den 5', (text) => {
    expect(parseDen(text)).toEqual({ key: '5', name: 'Den 5' });
  });

  it('keeps a named den and drops a missing one', () => {
    expect(parseDen('Dragons')).toEqual({ key: 'dragons', name: 'Dragons' });
    expect(parseDen(' ')).toBeNull();
    expect(parseDen(null)).toBeNull();
    expect(parseDen('N/A')).toBeNull();
  });
});

describe('computeTeamStandings', () => {
  it('averages positions by den and by rank', () => {
    const { dens, ranks } = computeTeamStandings(
      [...prelims, lane(5, PRELIM, 6)],
      NONE,
      ROSTER,
    );
    expect(dens).toEqual([
      {
        key: '1',
        name: 'Den 1',
        place: 1,
        score: 1.5,
        racers: 2,
        registered: 2,
        rank: 'Wolf',
      },
      {
        key: '2',
        name: 'Den 2',
        place: 2,
        score: 3.5,
        racers: 2,
        registered: 2,
        rank: 'Bear',
      },
    ]);
    // The cub with no den still counts for their rank.
    expect(ranks.map((r) => [r.name, r.place, r.score, r.racers])).toEqual([
      ['Wolf', 1, 1.5, 2],
      ['Bear', 2, 3.5, 2],
      ['Lion', 3, 5, 1],
    ]);
  });

  it('lets a den gain from advancing', () => {
    const { dens } = computeTeamStandings(
      [...prelims, lane(3, FINAL, 1), lane(4, FINAL, 2)],
      ALL,
      ROSTER,
    );
    expect(dens.map((d) => [d.name, d.score])).toEqual([
      ['Den 2', 1.5],
      ['Den 1', 3.5],
    ]);
  });

  it('shares a place between tied dens', () => {
    const { dens } = computeTeamStandings(
      [1, 3].map((carId) => lane(carId, PRELIM, 1)),
      NONE,
      ROSTER,
    );
    expect(dens.map((d) => d.place)).toEqual([1, 1]);
  });

  it('is empty before any heat is scored', () => {
    expect(computeTeamStandings([], ALL, ROSTER)).toEqual({
      dens: [],
      ranks: [],
    });
  });

  it('counts registered cubs who have not raced, without scoring them', () => {
    const { dens } = computeTeamStandings([lane(1, PRELIM, 1)], NONE, ROSTER);
    expect(dens).toMatchObject([{ score: 1, racers: 1, registered: 2 }]);
  });
});

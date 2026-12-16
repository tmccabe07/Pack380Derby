import { scheduleLaneRotation, ScheduledRound } from './lane-rotation';

/** Small seeded generator so a failing field size can be replayed. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cars = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const laneList = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** How many times each car ran each lane. */
function laneCounts(rounds: ScheduledRound<number>[]) {
  const counts = new Map<number, Map<number, number>>();
  for (const round of rounds)
    for (const heat of round)
      for (const { car, lane } of heat) {
        const perCar = counts.get(car) ?? new Map<number, number>();
        perCar.set(lane, (perCar.get(lane) ?? 0) + 1);
        counts.set(car, perCar);
      }
  return counts;
}

describe('scheduleLaneRotation', () => {
  it('never repeats a lane for any field of 4 to 100 cars on 4 or 6 lanes (property)', () => {
    for (const laneCount of [4, 6]) {
      for (let n = 4; n <= 100; n++) {
        const rounds = scheduleLaneRotation({
          cars: cars(n),
          lanes: laneList(laneCount),
          rounds: laneCount,
          random: seeded(n * 31 + laneCount),
        });
        const where = `${n} cars, ${laneCount} lanes`;
        expect(rounds).toHaveLength(laneCount);
        for (const round of rounds) {
          // Everyone races once per round, no lane is used twice in a heat.
          expect(
            round
              .flat()
              .map((p) => p.car)
              .sort((a, b) => a - b),
          ).toEqual(cars(n));
          for (const heat of round) {
            expect(new Set(heat.map((p) => p.lane)).size).toBe(heat.length);
          }
          const sizes = round.map((h) => h.length);
          expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(
            1,
          );
        }
        for (const perCar of laneCounts(rounds).values()) {
          expect([where, Math.max(...perCar.values())]).toEqual([where, 1]);
        }
      }
    }
  });

  it('gives every car every lane once when rounds equal lanes', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(60),
      lanes: laneList(6),
      rounds: 6,
      random: seeded(1),
    });
    for (const perCar of laneCounts(rounds).values()) {
      expect([...perCar.keys()].sort()).toEqual(laneList(6));
    }
  });

  it('runs 3 rounds of 60 cars without a lane repeat', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(60),
      lanes: laneList(6),
      rounds: 3,
      random: seeded(2),
    });
    for (const perCar of laneCounts(rounds).values()) {
      expect(Math.max(...perCar.values())).toBe(1);
    }
  });

  it('spreads repeats evenly when rounds exceed lanes', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(25),
      lanes: laneList(4),
      rounds: 6,
      random: seeded(3),
    });
    for (const perCar of laneCounts(rounds).values()) {
      const uses = laneList(4).map((l) => perCar.get(l) ?? 0);
      // 6 runs over 4 lanes: every lane at least once, none more than twice.
      expect(Math.min(...uses)).toBe(1);
      expect(Math.max(...uses)).toBe(2);
    }
  });

  it('avoids back-to-back heats when there is room', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(60),
      lanes: laneList(6),
      rounds: 3,
      random: seeded(4),
    });
    let backToBack = 0;
    for (let r = 1; r < rounds.length; r++) {
      const last = new Set(rounds[r - 1].at(-1)?.map((p) => p.car));
      for (const p of rounds[r][0]) if (last.has(p.car)) backToBack++;
    }
    expect(backToBack).toBe(0);
  });

  it('meets fewer repeat opponents than an independent shuffle', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(60),
      lanes: laneList(6),
      rounds: 3,
      random: seeded(5),
    });
    const pairs = new Map<string, number>();
    for (const round of rounds)
      for (const heat of round)
        for (const a of heat)
          for (const b of heat)
            if (a.car < b.car) {
              const key = `${a.car}-${b.car}`;
              pairs.set(key, (pairs.get(key) ?? 0) + 1);
            }
    const repeats = [...pairs.values()].filter((v) => v > 1).length;
    // Random shuffles repeat around 45 pairs on this field; rotation should be
    // well under that.
    expect(repeats).toBeLessThan(20);
  });

  it('continues from earlier rounds when regenerating (late entry)', () => {
    const first = scheduleLaneRotation({
      cars: cars(20),
      lanes: laneList(4),
      rounds: 1,
      random: seeded(6),
    });
    // Car 21 arrives after round 1 was run; rounds 2 and 3 are regenerated.
    const rest = scheduleLaneRotation({
      cars: cars(21),
      lanes: laneList(4),
      rounds: 2,
      history: first,
      random: seeded(7),
    });
    const all = [first[0], ...rest];
    for (const [car, perCar] of laneCounts(all)) {
      if (car <= 20) expect(Math.max(...perCar.values())).toBe(1);
    }
    for (const round of rest) {
      expect(round.flat()).toHaveLength(21);
    }
  });

  it('handles fewer cars than lanes', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(3),
      lanes: laneList(6),
      rounds: 3,
      random: seeded(8),
    });
    expect(rounds.every((r) => r.length === 1 && r[0].length === 3)).toBe(true);
    for (const perCar of laneCounts(rounds).values()) {
      expect(Math.max(...perCar.values())).toBe(1);
    }
  });

  it('uses only the lanes it is given', () => {
    const rounds = scheduleLaneRotation({
      cars: cars(11),
      lanes: [1, 2, 4, 5],
      rounds: 4,
      random: seeded(9),
    });
    for (const p of rounds.flat(2)) expect([1, 2, 4, 5]).toContain(p.lane);
  });

  it('returns nothing for no cars or no rounds', () => {
    expect(
      scheduleLaneRotation({ cars: [], lanes: [1, 2], rounds: 3 }),
    ).toEqual([]);
    expect(
      scheduleLaneRotation({ cars: cars(4), lanes: [1, 2], rounds: 0 }),
    ).toEqual([]);
  });
});

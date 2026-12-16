import { RaceStage } from '../common/types/race.types';
import {
  applyPick,
  bestOfTheRestHidden,
  hiddenRounds,
  parsePicks,
  unresolvedTieRanks,
  validPick,
} from './publication.logic';

describe('hiddenRounds', () => {
  it('hides every semifinal and final until something is published', () => {
    const hidden = hiddenRounds([]);
    expect(hidden).toHaveLength(6);
    expect(hidden.flatMap((h) => h.raceTypes)).not.toContain(
      RaceStage.PRELIMINARY,
    );
  });

  it('hides a published division’s other round but not the published one', () => {
    const hidden = hiddenRounds(['cub:30']);
    const cub = hidden.filter((h) => h.racerType === 'cub');
    expect(cub).toEqual([
      {
        racerType: 'cub',
        raceTypes: [RaceStage.SEMIFINAL, RaceStage.SEMI_DEADHEAT],
      },
    ]);
  });

  it('ties run-offs to the final and dead heats to the semifinal', () => {
    const hidden = hiddenRounds([]);
    const finals = hidden.find(
      (h) => h.racerType === 'adult' && h.raceTypes.includes(RaceStage.FINAL),
    );
    expect(finals?.raceTypes).toContain(RaceStage.FINAL_DEADHEAT);
  });

  it('shows everything once all rounds are published', () => {
    const all = ['cub', 'sibling', 'adult'].flatMap((d) => [
      `${d}:20`,
      `${d}:30`,
    ]);
    expect(hiddenRounds(all)).toEqual([]);
  });
});

describe('best of the rest', () => {
  it('stays hidden until it is published on its own', () => {
    expect(bestOfTheRestHidden([])).toBe(true);
    // Publishing the rounds alone doesn't reveal it.
    expect(bestOfTheRestHidden(['cub:20', 'cub:30'])).toBe(true);
    expect(bestOfTheRestHidden(['cub:best'])).toBe(false);
  });
});

describe('Best of the Rest ties', () => {
  const entries = [{ carId: 11 }, { carId: 17 }];

  it('only counts a pick that is still one of the tied cars', () => {
    expect(validPick([11, 17], 17)).toBe(17);
    expect(validPick([11, 17], 5)).toBeUndefined();
    expect(validPick([11], 11)).toBeUndefined();
    expect(validPick([11, 17], undefined)).toBeUndefined();
  });

  it('lists ranks whose tie has no valid pick', () => {
    expect(
      unresolvedTieRanks(
        { wolf: [11, 17], bear: [3], tiger: [4, 5], lion: [] },
        { wolf: 17, tiger: 99 },
      ),
    ).toEqual(['tiger']);
    expect(unresolvedTieRanks({ wolf: [11, 17] }, {})).toEqual(['wolf']);
  });

  it('flags a tie with no pick on every car', () => {
    expect(applyPick(entries, undefined, false)).toEqual([
      { carId: 11, tied: true },
      { carId: 17, tied: true },
    ]);
  });

  it('does not flag a single winner as tied', () => {
    expect(applyPick([{ carId: 3 }], undefined, true)).toEqual([
      { carId: 3, tied: false },
    ]);
  });

  it('shows organizers every tied car with the pick flagged', () => {
    expect(applyPick(entries, 17, true)).toEqual([
      { carId: 11, tied: true, winner: false },
      { carId: 17, tied: true, winner: true },
    ]);
  });

  it('shows everyone else only the picked car', () => {
    expect(applyPick(entries, 17, false)).toEqual([{ carId: 17, tied: false }]);
  });

  it('ignores a stale pick', () => {
    expect(applyPick(entries, 99, false)).toHaveLength(2);
  });

  it('reads saved picks defensively', () => {
    expect(parsePicks({ wolf: 17, bear: 'x' })).toEqual({ wolf: 17 });
    expect(parsePicks(null)).toEqual({});
    expect(parsePicks([1])).toEqual({});
  });
});

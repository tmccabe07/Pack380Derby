import { RaceStage } from '../common/types/race.types';
import { bestOfTheRestHidden, hiddenRounds } from './publication.logic';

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

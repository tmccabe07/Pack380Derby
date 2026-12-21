import {
  dropPlaceholderRows,
  isPlaceholderCar,
  isPlaceholderRacer,
} from './placeholders';

// Exactly what race generation wrote before #86.
const blankRacer = {
  id: 50,
  name: 'blank',
  den: 'N/A',
  rank: 'N/A',
  racerType: 'cub',
};
const blankCar = {
  id: 60,
  name: 'blank',
  weight: '0',
  racerId: 50,
  year: 9999,
  image: 'blank',
};

describe('isPlaceholderRacer', () => {
  it('matches a pre-#86 placeholder racer', () => {
    expect(isPlaceholderRacer(blankRacer)).toBe(true);
  });

  it('keeps a real racer named Blank', () => {
    expect(isPlaceholderRacer({ ...blankRacer, den: '3' })).toBe(false);
    expect(isPlaceholderRacer({ ...blankRacer, rank: 'wolf' })).toBe(false);
    expect(isPlaceholderRacer({ ...blankRacer, name: 'Blank' })).toBe(false);
  });
});

describe('isPlaceholderCar', () => {
  it('matches a pre-#86 placeholder car', () => {
    expect(isPlaceholderCar(blankCar)).toBe(true);
  });

  it('keeps a real car named blank', () => {
    expect(isPlaceholderCar({ ...blankCar, weight: '5.0' })).toBe(false);
    expect(isPlaceholderCar({ ...blankCar, year: 2025 })).toBe(false);
    expect(isPlaceholderCar({ ...blankCar, image: null })).toBe(false);
  });
});

describe('dropPlaceholderRows', () => {
  const realRacer = { id: 1, name: 'Racer 1', den: '3', rank: 'wolf' };
  const realCar = {
    id: 2,
    name: 'Car 2',
    weight: '5',
    year: 2025,
    image: null,
  };

  it('drops placeholder racers and counts them', () => {
    expect(dropPlaceholderRows('racer', [realRacer, blankRacer])).toEqual({
      rows: [realRacer],
      skipped: 1,
    });
  });

  it('drops placeholder cars', () => {
    expect(dropPlaceholderRows('car', [blankCar, realCar])).toEqual({
      rows: [realCar],
      skipped: 1,
    });
  });

  it.each(['heatLane', 'vote'])(
    'drops %s rows for cars that were not loaded',
    (delegate) => {
      const rows = [{ carId: 2 }, { carId: 60 }, { carId: 2 }];
      expect(dropPlaceholderRows(delegate, rows, new Set([2]))).toEqual({
        rows: [{ carId: 2 }, { carId: 2 }],
        skipped: 1,
      });
    },
  );

  it('needs the loaded car ids for heat lanes', () => {
    expect(() => dropPlaceholderRows('heatLane', [])).toThrow(
      'Car ids are needed to load heatLane',
    );
  });

  it('leaves other tables alone', () => {
    const rows = [{ id: 1, raceName: 'blank' }];
    expect(dropPlaceholderRows('race', rows)).toEqual({ rows, skipped: 0 });
  });
});

import { anonymizeTable, EXPORT_TABLES } from './anonymize';

describe('anonymizeTable', () => {
  it('replaces racer names and keeps everything else', () => {
    const rows = [
      { id: 7, name: 'Real Scout', den: '3', rank: 'wolf', racerType: 'cub' },
    ];
    expect(anonymizeTable('racer', rows)).toEqual([
      { id: 7, name: 'Racer 7', den: '3', rank: 'wolf', racerType: 'cub' },
    ]);
  });

  it('replaces car names and drops images, keeping the racer link', () => {
    const rows = [
      {
        id: 4,
        name: "Real Scout's Truck",
        weight: '5oz',
        racerId: 7,
        year: 2026,
        image: 'data:image/jpeg;base64,/9j/4AAQ',
      },
    ];
    expect(anonymizeTable('car', rows)).toEqual([
      {
        id: 4,
        name: 'Car 4',
        weight: '5oz',
        racerId: 7,
        year: 2026,
        image: null,
      },
    ]);
  });

  it('keeps results unchanged so standings still work', () => {
    const rows = [
      {
        id: 1,
        lane: 2,
        result: 1,
        carId: 4,
        heatId: 1,
        raceId: 1,
        raceType: 10,
        racerType: 'cub',
      },
    ];
    expect(anonymizeTable('heatlane', rows)).toEqual(rows);
  });

  it('drops fields that are not on the allowlist', () => {
    const rows = [{ id: 1, name: 'Real Scout', parentEmail: 'x@example.com' }];
    expect(anonymizeTable('racer', rows)).toEqual([{ id: 1, name: 'Racer 1' }]);
  });

  it('does not add fields the export did not have', () => {
    expect(anonymizeTable('car', [{ id: 1, name: 'Zoom' }])).toEqual([
      { id: 1, name: 'Car 1' },
    ]);
  });

  it('throws for a table it has no rules for', () => {
    expect(() => anonymizeTable('competitionConfig', [])).toThrow(
      /No anonymize rules/,
    );
  });

  it('covers every table that export-db writes', () => {
    expect(EXPORT_TABLES.sort()).toEqual(
      ['car', 'heatlane', 'race', 'racer', 'vote', 'voteCategory'].sort(),
    );
  });
});

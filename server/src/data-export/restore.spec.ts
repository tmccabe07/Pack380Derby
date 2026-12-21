import { resetIdSequenceSql, resolveModel } from './restore';

describe('resolveModel', () => {
  it.each(['heatlane', 'heatLane', 'HeatLane', 'HEATLANE'])(
    'maps %s to the HeatLane model and table',
    (name) => {
      expect(resolveModel(name)).toEqual({
        delegate: 'heatLane',
        table: 'HeatLane',
        autoincrementId: true,
      });
    },
  );

  it('maps the export file prefix voteCategory to its model', () => {
    expect(resolveModel('voteCategory')).toEqual({
      delegate: 'voteCategory',
      table: 'VoteCategory',
      autoincrementId: true,
    });
  });

  it('covers every table that export-db.ts writes', () => {
    for (const name of [
      'car',
      'racer',
      'vote',
      'voteCategory',
      'heatlane',
      'race',
    ]) {
      expect(resolveModel(name).autoincrementId).toBe(true);
    }
  });

  it('reports a fixed id as having no sequence', () => {
    expect(resolveModel('competitionConfig').autoincrementId).toBe(false);
  });

  it('uses the mapped table name when a model has one', () => {
    const models = [
      {
        name: 'Racer',
        dbName: 'racers',
        fields: [{ isId: true, default: { name: 'autoincrement', args: [] } }],
      },
    ];
    expect(resolveModel('racer', models)).toEqual({
      delegate: 'racer',
      table: 'racers',
      autoincrementId: true,
    });
  });

  it('rejects an unknown table and lists the valid ones', () => {
    expect(() => resolveModel('racers')).toThrow(
      /Unknown table "racers"\. Expected one of: .*Racer.*HeatLane/,
    );
  });
});

describe('resetIdSequenceSql', () => {
  it('resets the sequence past the highest id, or to 1 when empty', () => {
    expect(resetIdSequenceSql('HeatLane')).toBe(
      `SELECT setval(pg_get_serial_sequence('"HeatLane"', 'id'), ` +
        `COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "HeatLane"`,
    );
  });

  it('rejects a table name that is not a plain identifier', () => {
    expect(() => resetIdSequenceSql('Racer"; DROP TABLE "Car')).toThrow(
      'Invalid table name',
    );
  });
});

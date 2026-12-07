import { Prisma } from '@prisma/client';
import { BACKUP_TABLES } from './tables';
import { resolveModel } from './restore';

describe('BACKUP_TABLES', () => {
  // If this fails you added a model to schema.prisma: add it to tables.ts
  // (in load order) and to scripts/export-db.ts, or backups will miss it.
  it('covers every model in the schema', () => {
    const models = Prisma.dmmf.datamodel.models.map((m) => m.name).sort();
    expect(BACKUP_TABLES.map((t) => t.table).sort()).toEqual(models);
  });

  it('agrees with resolveModel on delegate, table and id sequence', () => {
    for (const t of BACKUP_TABLES) {
      expect(resolveModel(t.key)).toEqual({
        delegate: t.delegate,
        table: t.table,
        autoincrementId: t.autoincrementId,
      });
    }
  });
});

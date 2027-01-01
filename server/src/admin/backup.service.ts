import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BACKUP_TABLES } from '../data-export/tables';
import { resetIdSequenceSql } from '../data-export/restore';
import { errorMessage } from '../common/utils/error';
import {
  Backup,
  BACKUP_VERSION,
  findBackupProblems,
  parseBackup,
  RESTORE_CONFIRMATION,
  Row,
} from './backup-format';

type Delegate = { createMany(args: { data: Row[] }): Promise<unknown> };

@Injectable()
export class BackupService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every table, read in one transaction so they're from the same moment. */
  async createBackup(): Promise<Backup> {
    const p = this.prisma;
    const orderById = { orderBy: { id: 'asc' as const } };
    const [racer, car, race, voteCategory, heatlane, vote, config] =
      await p.$transaction([
        p.racer.findMany(orderById),
        // Without photos, which would make the file too big to download or
        // restore. scripts/export-photos.ts saves those.
        p.car.findMany({
          ...orderById,
          omit: { photoKey: false, thumbKey: false },
        }),
        p.race.findMany(orderById),
        p.voteCategory.findMany(orderById),
        p.heatLane.findMany(orderById),
        p.vote.findMany(orderById),
        p.competitionConfig.findMany(orderById),
      ]);
    return {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      tables: {
        racer,
        car,
        race,
        voteCategory,
        heatlane,
        vote,
        competitionConfig: config,
      } as unknown as Backup['tables'],
    };
  }

  /**
   * Loads a backup into an empty database, all or nothing. The competition
   * settings row is created at startup, so it doesn't count as data and is
   * replaced by the backup's.
   */
  async restore(
    raw: unknown,
    confirmation: string,
  ): Promise<{ restored: Record<string, number> }> {
    if (confirmation !== RESTORE_CONFIRMATION) {
      throw new BadRequestException(
        `Type ${RESTORE_CONFIRMATION} to confirm the restore.`,
      );
    }
    const backup = parseBackup(raw);
    const problems = findBackupProblems(backup);
    if (problems.length > 0) {
      const shown = problems.slice(0, 5).join(' ');
      const more = problems.length > 5 ? ` (+${problems.length - 5} more)` : '';
      throw new BadRequestException(
        `The backup is inconsistent: ${shown}${more}`,
      );
    }
    await this.requireEmptyDatabase();

    try {
      await this.prisma.$transaction(
        async (tx) => {
          for (const { key, delegate } of BACKUP_TABLES) {
            if (key === 'competitionConfig') continue;
            const rows = backup.tables[key];
            if (rows.length === 0) continue;
            await (tx as unknown as Record<string, Delegate>)[
              delegate
            ].createMany({ data: rows });
          }
          const config = backup.tables.competitionConfig?.[0];
          if (config) {
            // updatedAt is set by the database on write.
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { id, updatedAt, ...settings } = config;
            await tx.competitionConfig.upsert({
              where: { id: 1 },
              update: settings,
              create: { ...settings, id: 1 },
            });
          }
          // Rows were inserted with their old ids, which doesn't move the id
          // sequences. Without this the next new racer or car would collide.
          for (const { table, autoincrementId } of BACKUP_TABLES) {
            if (autoincrementId) {
              await tx.$executeRawUnsafe(resetIdSequenceSql(table));
            }
          }
        },
        { timeout: 120_000, maxWait: 10_000 },
      );
    } catch (err) {
      if (err instanceof HttpException) throw err;
      // Prisma errors put the reason on the last line, after a long preamble.
      const reason = errorMessage(err).trim().split('\n').pop();
      throw new BadRequestException(
        `The backup could not be restored, and nothing was changed: ${reason}`,
      );
    }

    return {
      restored: Object.fromEntries(
        BACKUP_TABLES.map(({ key }) => [key, backup.tables[key]?.length ?? 0]),
      ),
    };
  }

  private async requireEmptyDatabase(): Promise<void> {
    const p = this.prisma;
    const [racers, cars, races, heatLanes, votes, categories] =
      await p.$transaction([
        p.racer.count(),
        p.car.count(),
        p.race.count(),
        p.heatLane.count(),
        p.vote.count(),
        p.voteCategory.count(),
      ]);
    if (racers + cars + races + heatLanes + votes + categories > 0) {
      throw new ConflictException(
        `Restore only works into an empty database. This one has ${racers} racers, ${cars} cars and ${races} races.`,
      );
    }
  }
}

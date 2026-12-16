// The tables in a backup, in the order they must be loaded: a row's foreign
// keys point at tables earlier in this list. `key` is the export file prefix
// used by scripts/export-db.ts, so an app backup and a CLI export line up.
export interface BackupTable {
  /** Key in a backup's `tables` object and prefix of the CLI export files. */
  key: string;
  /** Prisma client property, e.g. `heatLane`. */
  delegate: string;
  /** Database table name, for resetting the id sequence. */
  table: string;
  /** Whether rows get ids from a sequence that needs resetting after a load. */
  autoincrementId: boolean;
  /** A backup may leave this table out (CLI exports from before it existed). */
  optional?: boolean;
}

export const BACKUP_TABLES: readonly BackupTable[] = [
  { key: 'racer', delegate: 'racer', table: 'Racer', autoincrementId: true },
  { key: 'car', delegate: 'car', table: 'Car', autoincrementId: true },
  { key: 'race', delegate: 'race', table: 'Race', autoincrementId: true },
  {
    key: 'voteCategory',
    delegate: 'voteCategory',
    table: 'VoteCategory',
    autoincrementId: true,
  },
  {
    key: 'heatlane',
    delegate: 'heatLane',
    table: 'HeatLane',
    autoincrementId: true,
  },
  { key: 'vote', delegate: 'vote', table: 'Vote', autoincrementId: true },
  {
    key: 'competitionConfig',
    delegate: 'competitionConfig',
    table: 'CompetitionConfig',
    autoincrementId: false,
    optional: true,
  },
];

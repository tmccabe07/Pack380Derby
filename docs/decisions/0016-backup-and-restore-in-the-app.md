# 16. Back up and restore from the app, into an empty database

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #94

## Context

Backups at the last event were made by hand: API calls and a database dump. The CLI scripts (`export-db.ts`, `load-db.ts`) work one table at a time, don't cover the competition settings, aren't transactional and need the tables loaded in the right order by hand. Issue #94 asks for download, CSV export and restore from the UI, with the acceptance criterion that backup then restore into an empty database reproduces the same results page.

## Decision

- **One JSON file.** `GET /api/admin/backup` returns `{ version, exportedAt, tables }`. The tables are the same row arrays the CLI export writes (racers, cars with photos, races, heat lanes, vote categories, votes, competition settings), with their original ids. `server/src/data-export/tables.ts` is the one list of tables and their load order; a unit test fails if a model is added to the schema without being added to it.
- **Restore is `POST /api/admin/restore`**, a file upload plus `confirm=RESTORE`. It checks the file's version and that every row's ids and references are consistent, then loads every table in one transaction and resets the id sequences, so it is all or nothing.
- **Only into an empty database.** It returns 409 if there are any racers, cars, races, heat lanes, votes or vote categories. The competition settings row is created at startup, so it doesn't count as data and the backup's settings replace it. There is no merge and no overwrite.
- **Organizers only, reads included.** Every `/admin` route is organizer only, because a backup holds every name and photo. A test checks this.
- **CSV exports** for racers, cars (without the base64 photos) and results (one row per lane with its place). Text that starts with `=`, `+`, `-` or `@` gets a leading apostrophe so a spreadsheet doesn't run it as a formula.
- **The CLI scripts stay.** `export-db.ts` now also writes the competition settings, so a CLI export and an app backup cover the same tables.

## Consequences

- To restore over a database that has data, empty it first (`scripts/clear-db.ts`) or start from a fresh database. The app has no "delete everything" button on purpose.
- Backups include photos as base64, so the file can be large.
- Restore needs the same schema version as the backup. A backup from an older schema may fail on a missing column; the error says nothing was changed.
- Real backups must stay out of git (see the README's "Event data and exports").

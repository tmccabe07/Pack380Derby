# Pack380Derby
Cub Scouts Pack 380 Pinewood Derby application

To make a change, start with [CONTRIBUTING.md](./CONTRIBUTING.md). Race-day instructions are in [docs/guides](./docs/guides/README.md).

## Infrastructure

Copy `iac/terraform.tfvars.example` to `iac/terraform.tfvars` and replace the
placeholders with the appropriate AWS resource IDs and credentials. Configure
AWS credentials separately, then run `terraform init` and `terraform plan`
from `iac/`. Do not commit variable files or Terraform state.

Before planning against an existing deployment, securely obtain its current
state or configure the agreed remote backend. Planning without the existing
state may propose creating duplicate resources. Maintainers must rotate any
credentials previously committed in state or variable files, update the running
deployment, coordinate removal of those files from Git history, and decide
whether to use remote state.

## Architecture

- [Web Service](./server)
- [Web Application](./app)

## Development

### Setup Database

If using postgres. Setup with `brew` on a Mac or similar on Windows.


### Getting Started server

```bash
cd server
npm install
cp env.example .env       # Windows: copy env.example .env
cp env.example dev.env    # Windows: copy env.example dev.env
```

The server needs both files:

- `.env` is read by Prisma (`npm run db:migrate`). Set `DATABASE_URL`.
- `dev.env` is read by `npm run start:dev`. Set `DATABASE_URL` and the two passwords: `API_BEARER_TOKEN` (participants) and `ORGANIZER_TOKEN` (organizers). They must be different, or the server won't start. See [SETUP_AUTHENTICATION.md](./SETUP_AUTHENTICATION.md).

```bash
npm run db:migrate
npm run start:dev
```


visit API Docs at http://localhost:3000/api/docs (https if `USE_SSL=true`)

### Getting started with app

```bash
cd app
npm install
cp env.example .env       # Windows: copy env.example .env
```

`.env` only needs `NEXT_PUBLIC_DERBY_API_URL` (the server's address). Don't put a password in it: anything named `NEXT_PUBLIC_*` is sent to every browser. You log in to the app with the participant or organizer password from `server/dev.env`.

```bash
npm run start:dev
```


## Testing

See [TESTING.md](./TESTING.md). For each package's commands, see the test and lint table in [CLAUDE.md](./CLAUDE.md).


## Event data and exports

Real event data (scout names, car photos, results) must never be committed.
Git ignores two folders at the repo root for it:

| Folder | What goes there |
|--------|-----------------|
| `data/` | Exports from `server/scripts/export-db.ts`, with real names. |
| `backup/` | Database backups, e.g. `pg_dump` files. |

Ignored files aren't saved anywhere by git, so they exist only on the laptop
that made them. After the derby, copy the export to a backed-up place (such as
the pack's shared drive) to keep the results.

### Export the database

From `server/`, with `DATABASE_URL` set in `server/.env`:

```bash
npx ts-node scripts/export-db.ts jan30   # writes ../data/<table>_jan30.json
```

### Back up and restore from the app

Organizers can use **Backup** in the sidebar (`/backup`) to:

- **Download backup**: one JSON file with everything except car photos (racers, cars, races, heats, results, votes, competition settings). It has real names, so keep it out of git, for example in `data/` or the pack's shared drive.
- **Export CSV**: racers, cars (no photos) or results, for spreadsheets.
- **Restore from backup**: loads a backup file into an **empty** database after you type `RESTORE`. It is refused if the database already has racers, cars or races, and it is all or nothing. To restore over existing data, first run `npx ts-node scripts/clear-db.ts`. See [decision 0016](docs/decisions/0016-backup-and-restore-in-the-app.md).

### Car photos

Backups don't include photos. From `server/`:

```bash
npx ts-node scripts/export-photos.ts   # saves them to ../data/photos
npx ts-node scripts/import-photos.ts   # puts them back, after restoring a backup
```

Both take a folder as an optional argument. Photos are matched to cars by id, so import them only after restoring the backup from the same event. For the hosted site, see "Photos" in [server/PRODUCTION.md](server/PRODUCTION.md#photos).

### Anonymize an export

To turn an export into test data, for example to reproduce a bug from the
event, make an anonymized copy:

```bash
npx ts-node scripts/anonymize-export.ts jan30                     # -> test/fixtures/ (committed)
npx ts-node scripts/anonymize-export.ts jan30 --out ../data/anon  # -> local only, ignored
```

The copy replaces racer and car names with `Racer <id>` and `Car <id>`, drops
car photos, and drops any field not on the allowlist in
`server/src/data-export/anonymize.ts`. IDs are kept, so heats, results and
votes still line up. The original export is not changed.

A unit test (`server/src/data-export/fixtures.spec.ts`) fails if any fixture
in `server/test/fixtures/` has a non-generated name or an image.

### Load data

```bash
npx ts-node scripts/clear-db.ts
npx ts-node scripts/load-db.ts racer_jan30.json racer                      # from ../data/
npx ts-node scripts/load-db.ts test/fixtures/racer_small.json racer        # a fixture
```

`load-db.ts` replaces the table's rows, then resets its id sequence past the
highest loaded id, so new racers, cars and races don't collide with restored
ones. The table name ignores case, so the export file prefix works as is
(`heatlane`, `voteCategory`). Load parent tables first: racer, car, race,
heatlane, then voteCategory and vote. Exports from before #86 contain
placeholder "blank" racers and cars; `load-db.ts` skips them, along with the
heat lanes and votes that point at them.

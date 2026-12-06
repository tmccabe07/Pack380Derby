# Pack380Derby
Cub Scouts Pack 380 Pinewood Derby application

## Architecture

- [Web Service](./server)
- [Web Application](./client)

## Development

### Setup Database

If using postgres. Setup with `brew` on a Mac or similar on Windows.


### Getting Started server

```bash
cd server
npm install
cp env.example .env
```

modify the `.env` for your configuration

```bash
npm run db:migrate
npm run start:dev
```


visit API Docs at https://localhost:3000/api/docs

### Getting started with app

```bash
cd app
npm install
cp env.example .env
```

modify the `.env` for your configuration

```bash
npm run start:dev
```


## Testing

### Playwright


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

# CLAUDE.md

Pack 380 Pinewood Derby app. The derby is January 30: prefer small, safe changes over new features.

This file is the single source of project conventions for humans and AI agents.

## Layout

| Path | What |
|------|------|
| `server/` | NestJS REST API (port 3000). Prisma schema and migrations in `server/prisma/`. API docs at `/api/docs`. |
| `app/` | Next.js web app (port 3001). Vitest unit tests, Playwright e2e in `app/tests/`. |
| `tests/`, `playwright.config.ts` | Root-level Playwright UI tests. |
| `server/test/fixtures/`, `test-data/` | Small synthetic seed and import files. The only event data allowed in git. |
| `data/`, `backup/` | Local-only real exports and backups. Git-ignored; see README "Event data and exports". |
| `iac/` | Terraform. Don't touch unless the issue asks. |
| `docs/decisions/` | Decision records. Check before reversing a past decision; add a record for significant new ones. |

Architecture: the API provides REST endpoints for objects; client utilities in `app/src/lib/api/` give typed access to the API; components wrap views of objects; `app/src/app/` pages only do routing and composition.

## Setup

Requires Node LTS and PostgreSQL.

```bash
npm install                      # root: Playwright and npm-run-all
cd server && npm install
cp env.example .env              # Windows: copy env.example .env
cp env.example dev.env           # Windows: copy env.example dev.env
cd ../app && npm install
cp env.example .env              # Windows: copy env.example .env
```

The server needs **both** env files:
- `server/.env` is read by the Prisma CLI (`npm run db:migrate`, `db:generate`). Needs `DATABASE_URL`.
- `server/dev.env` is read at runtime by `npm run start:dev`. Needs `DATABASE_URL`, `API_BEARER_TOKEN` (participant password) and `ORGANIZER_TOKEN` (organizer password). They must differ, or the server won't start.

You log in to the app with one of those two passwords; `app/.env` holds no token. Routes that change data are organizer only unless marked `@ParticipantAllowed()`. See `SETUP_AUTHENTICATION.md`.

Then run `npm run db:migrate` in `server/`, and `npm run start:all` at the root to start both server and app.

## Test and lint

| Package | Commands |
|---------|----------|
| server | `npm run lint` (`lint:fix` to auto-fix), `npm test` (Jest, `*.spec.ts` next to source), `npm run test:e2e`, `npm run smoke` (API smoke test; needs PostgreSQL running) |
| app | `npm run lint`, `npm test` (Vitest), `npm run test:e2e` (Playwright) |
| root | `npm run test:playwright` |

Run lint and tests for every package you changed before opening a PR. CI runs lint for both packages, failing on any error or warning, and the server unit tests. For server changes, also run `npm run smoke`: it builds and starts the server against a throwaway `derby_smoke` database, checks the main API flows, then removes the database. It never touches your own database.

## Conventions

- TypeScript everywhere. Follow the existing ESLint and Prettier config; don't reformat unrelated code.
- Add unit tests next to the code; prefer Playwright for UI behavior.
- Add comments where intent isn't obvious from the code.
- Database: any change to `server/prisma/schema.prisma` needs a migration (`npx prisma migrate dev --name <desc>`) committed with it. Never edit an applied migration.
- Don't upgrade dependencies unless the issue requires it.

## Never commit

- `.env`, `*.env`, tokens, passwords, certificates, `iac/derby.pem`
- Terraform state or `*.tfvars`
- Real event data: scout names, registrations, race results. Use synthetic data in `server/test/fixtures/` or `test-data/`; make fixtures from real exports with `server/scripts/anonymize-export.ts`.
- Build output (`dist/`, `build/`, `.next/`), `.vs/`

## Workflow and definition of done

- Branch as `issue-<N>-<short-slug>`. Never push to `main`.
- Stay within the issue's scope. If it's ambiguous, ask in an issue comment instead of guessing.
- Done means: tests added or updated, lint and tests pass locally, CI green, schema changes include a migration, and the PR links the issue (`Closes #N`) and fills in the template's test-evidence section.

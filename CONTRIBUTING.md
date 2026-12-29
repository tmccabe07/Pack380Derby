# Contributing

This app runs a live event, so a small, safe change beats a clever one.

[CLAUDE.md](./CLAUDE.md) holds the project conventions, for people and AI agents alike. This page is the order of steps; if the two disagree, CLAUDE.md wins.

## Before you start

- **Find or open an issue.** Every change links to one. If the scope is unclear, ask in an issue comment instead of guessing.
- **Check the decision records** in [docs/decisions](./docs/decisions/README.md) before changing how something already works.
- **Check for a code freeze.** Ahead of an event, the release is tagged and only serious (P0) defects get fixed. After that, a change needs both maintainers' approval and a green end-to-end run. For the January 30, 2027 derby, see [#101](https://github.com/tmccabe07/Pack380Derby/issues/101).

## Get the code

- **Maintainers and collaborators** (write access): clone this repository.
- **Everyone else:** [fork it](https://github.com/tmccabe07/Pack380Derby/fork), then clone your fork and add this repository as `upstream`:

  ```bash
  git clone https://github.com/<your-username>/Pack380Derby.git
  cd Pack380Derby
  git remote add upstream https://github.com/tmccabe07/Pack380Derby.git
  ```

## Set up

1. Install Node LTS and PostgreSQL.
2. Follow [Setup in CLAUDE.md](./CLAUDE.md#setup). The server needs two env files, `server/.env` and `server/dev.env`.
3. From the repo root, run `npm run start:all`. The API is on port 3000 (docs at `/api/docs`) and the app on port 3001.

Passwords and roles are explained in [SETUP_AUTHENTICATION.md](./SETUP_AUTHENTICATION.md).

## Make the change

1. Branch from an up-to-date `main` as `issue-<N>-<short-slug>`. Never push to `main`. On a fork, start from this repository's `main`: `git fetch upstream`, then `git switch -c issue-<N>-<short-slug> upstream/main`.
2. Stay within the issue. Put anything else you notice in a new issue.
3. Add or update tests: unit tests next to the code, Playwright for UI behavior. See [TESTING.md](./TESTING.md).
4. If you change `server/prisma/schema.prisma`, commit a migration with it (`npx prisma migrate dev --name <desc>` in `server/`). Never edit a migration that has been applied.
5. If you make a significant choice, add a [decision record](./docs/decisions/README.md).
6. Update the docs your change makes wrong.

## Check it

Run these in every package you changed.

| Package | Commands |
|---------|----------|
| `server/` | `npm run lint`, `npm test`, `npm run build`, `npm run smoke` |
| `app/` | `npm run lint`, `npm test`, `npm run build` |

Run `npm run test:e2e` in `app/` if UI or API behavior changed. It empties its test database on every run; see [TESTING.md](./TESTING.md).

CI runs lint (no warnings allowed), unit tests and builds for both packages, and the end-to-end tests. It does not run `npm run smoke`, so that one is up to you.

## Open a pull request

- Fill in the [template](./.github/pull_request_template.md): a summary, `Closes #N`, and test evidence. Add screenshots for UI changes.
- From a fork, push your branch to the fork and open the pull request against `main` here.
- Get CI green before asking for review. On your first pull request from a fork, CI may wait for a maintainer to approve the run.

## Never commit

Passwords, tokens, `.env` files, certificates, Terraform state, build output, or real event data (scout names, photos, results). Use synthetic data in `server/test/fixtures/` or `test-data/`. To turn a real export into test data, see [Anonymize an export](./README.md#anonymize-an-export).

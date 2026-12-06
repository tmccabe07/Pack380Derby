# 4. Run lint in CI and fail on warnings

- **Status:** Accepted. The decision to keep server tests out of CI is superseded by [0006](0006-server-tests-in-ci.md).
- **Date:** 2026-12-06
- **Issue / PR:** #122

## Context

Lint didn't run anywhere automatically. CLAUDE.md asked contributors to run it before opening a PR, but the server had about 1,500 problems and the app's `lint` script didn't work, so nobody could tell new problems from old ones. The debt included nine un-awaited `expect(...).resolves` assertions in `racer.service.spec.ts`: tests that passed whether or not the code worked. `no-floating-promises`, the rule that reports these, is configured as a warning, so failing only on errors would not catch them.

#122 fixed every server and app lint problem, so both packages now lint clean.

## Decision

- Add a `Lint` GitHub Actions workflow (`.github/workflows/lint.yml`) that runs on pushes and pull requests to `main`, with one job per package.
- Run `npm run lint -- --max-warnings 0`, so a warning fails the build the same as an error.
- The server job runs `prisma generate` before linting. Lint is type-aware, and without the generated client every Prisma type is `any`. Generating doesn't need a database, so the job sets a placeholder `DATABASE_URL`.
- Don't add the server's Jest tests to CI yet. Twelve tests in ten suites already fail on `main`, so the job would fail on every PR. Add them once those tests are fixed.

## Consequences

- A PR with a lint error or warning shows a failed check. Run `npm run lint` locally, or `npm run lint:fix` for fixable problems, before pushing.
- To allow something the rules report, change the rule in the package's `eslint.config.mjs` with a comment explaining why, as the server does for `unbound-method` in spec files. Don't raise `--max-warnings`.
- Until the server tests run in CI, a change can break them without a failed check. Run `npm test` in `server/` locally.

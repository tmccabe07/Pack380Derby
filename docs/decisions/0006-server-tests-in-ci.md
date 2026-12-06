# 6. Run server unit tests in CI

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #140
- **Supersedes:** the part of [0004](0004-lint-in-ci.md) that kept server tests out of CI

## Context

[0004](0004-lint-in-ci.md) added lint to CI but left the server's Jest tests out, because 12 tests in 10 suites already failed on `main`. Most failures were tests that had fallen behind the code:

- "should be defined" tests didn't provide the dependencies their class now needs.
- One test expected the root route's old text.
- `CarService` tests expected exceptions that the controller, not the service, throws.
- `racer.service.spec.ts` didn't compile, so its 11 tests never ran.

Without tests in CI, a change could break them with no failed check.

#140 fixed the tests. All 18 suites pass, and none of them need a database.

## Decision

- Add a `Server tests` GitHub Actions workflow (`.github/workflows/server-tests.yml`) that runs `npm test` in `server/` on pushes and pull requests to `main`.
- Generate the Prisma client first, as the lint job does, because ts-jest type-checks the specs.
- Unit tests must not need a database. Mock `PrismaService` and other dependencies, as the existing specs do.
- Keep tests that need PostgreSQL out of CI: `npm run test:e2e` and `npm run smoke`. Run them locally for server changes, as CLAUDE.md says.
- Not-found handling stays in the controllers: services return `null` and controllers throw `NotFoundException`. #140 also made races follow this pattern; before, a missing race returned 200 with an empty body. Test the 404 in the controller spec, and test the `null` in the service spec.

## Consequences

- A PR that breaks a server unit test shows a failed check.
- A test that needs a database fails in CI. Mock the database, or move the test to the e2e suite.
- The app's tests (Vitest and Playwright) aren't covered by this record.

# 10. Keep the honor system for voting

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #153

## Context

Since decision 0007 there are two shared passwords, one for organizers and one for participants. A participant chooses themselves on the voting page before voting, and the API trusts the `voterId` in the request. Anyone with the participant password can vote as someone else, vote more than once under different names, and read anyone's votes with `GET /api/voting/voter/:voterId`. Vote totals are already organizer only.

Issue #153 listed three options: keep the honor system, give each family a code at check-in, or create personal accounts.

## Decision

**Keep the honor system.** Pack 380 leadership decided at the committee meeting on 2026-12-06 that they don't want personal logins and would like to continue with the honor system. They made clear that the honor system is fine, so this isn't limited to the January 30 derby. Voting stays as described in 0007: one shared participant password, and voters choose themselves.

No per-family codes or accounts will be added, and no code changes are needed.

## Consequences

- The gaps listed above remain and are accepted. Organizers deal with suspicious votes by reviewing and deleting them.
- There is no screen for deleting a single vote. An organizer can do it through the API with `DELETE /api/voting/:id` (organizer password), for example from the API docs at `/api/docs`.
- If the pack changes its mind, add a new record that supersedes this one. Option 2 from #153 (one code per family, handed out at check-in) is the lighter-weight route.

# 19. People's Choice results: organizer publishes, public sees only the winner

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #189

## Context

Vote totals are organizer only. Organizers had no way to flag a tie, change a winner, or share the outcome, and families only saw race standings on `/results`.

## Decision

- Each voting category has a **published** flag (default off), an optional **winner override** (a car) and an optional organizer note, all on `VoteCategory`.
- The winner is the override if there is one, otherwise the car with the most votes. A tie for first has no winner until the organizer picks one.
- A category can't be published without a winner (tie with no override, or no votes). Unpublishing is always allowed.
- `/results` shows a **People's Choice** section with the winner of each published category. **Only the winner**: no runner-ups, no vote counts, no note. This was decided on #189.
- The public data comes from `GET /api/voting/winners`. The participant-readable `GET /api/voting/category` returns only id, name and description, so an override or published flag can't leak early.

## Consequences

- An override replaces the vote count and is only visible to organizers. Clearing it goes back to the count.
- Overriding a published category changes what the public sees right away.
- Votes deleted after publishing can change the computed winner of a published category; unpublish and republish to check it.

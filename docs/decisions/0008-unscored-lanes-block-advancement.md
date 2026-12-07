# 8. Unscored lanes are null and block advancement

- **Status:** Accepted. The point about blank filler cars is superseded by [0009](0009-empty-lanes-without-placeholders.md), which removed them.
- **Date:** 2026-12-06
- **Issue / PR:** #85

## Context

New heats were created with every lane's result set to `0`, meaning "not run yet". Places are added up and the lowest total advances, so an unscored lane counted as the best possible result. A car with a missing result could advance ahead of everyone. Dead heats had the same problem: as soon as a dead heat's lanes existed, advancement treated it as decided, and every tied car scored 0.

## Decision

- **`null` means not scored.** `HeatLane.result` was already nullable. New heats are created with `null`, and a data migration turns existing `0` results into `null`. 0 was never a valid place, so no real result is lost.
- **0 is still accepted from clients.** The API, including CSV import, stores an incoming `0` as `null`, so older clients and files keep working. Sending 0 clears a lane's result.
- **Advancement needs a complete stage.** Creating the next stage returns 400 if any lane in the previous stage, or in that stage's dead heat, has no result. The message names the heats, numbered as the app shows them (for example `preliminary race 12 heats 2, 5`).
- **Blank filler cars don't count.** Their lanes are left out of the check, because they're never part of scoring.
- **A dead heat is only used once fully scored.** Because of the check above, an unscored dead heat blocks advancement instead of being used with every car on 0.
- **The app shows `—` for an unscored lane** instead of `0`.

## Consequences

- **No-shows and cars that drop out:** advancement stays blocked until every one of their lanes has a place. On race day, the organizer enters **last place** (the number of lanes in the heat) for each heat the car misses. That car can't advance unfairly, and the stage can move on.
- If a lane was scored by mistake, there is no "clear" button in the app; an organizer can send `PATCH /api/heat-lane/:id/0` to clear it.
- The Results page still skips unscored lanes rather than refusing, so a car with some results missing can look better than it is there until the stage is complete. That's outside #85.

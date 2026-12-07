# 13. Save a heat's results in one request

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #88

## Context

The app saved a heat by sending one request per lane. If the connection dropped partway, some lanes were saved and others weren't, and the server never checked that places were unique or in range. Checking in the app lagged a keystroke behind, so the last field was only checked after tabbing out. A scored heat opened ready for typing, looking the same as one that hadn't been run, and getting to the next heat took several clicks.

Issue #88 also asks for tablet-sized controls, an optional tap-in-finish-order entry, and a "current heat" pointer on the server for displays to follow. Those are split out so this change stays small before the derby.

## Decision

- **One request per heat.** `PUT /api/race/:raceId/heat/:heatId/results` takes a place for every car in the heat and writes them in one database transaction. It returns 400 if a car is missing, a lane isn't in the heat, two cars share a place, or a place is outside 1 to the number of cars. It can't clear a heat's results.
- **The old per-lane routes stay** (`PATCH /api/heat-lane/:id/:result` and `PATCH /api/heat-lane/:id`) for compatibility and the smoke test's bulk scoring, but the app no longer uses them.
- **Next heat stays in the same stage and division.** `GET /api/race/:raceId/heat/:heatId/next` returns the first unscored heat after this one, by race and then heat, in races with the same `raceType` and `racerType`. If there's none after it, it returns a skipped earlier heat. A dead heat or run-off is its own stage, so scoring a preliminary never jumps into its dead heat.
- **Scored heats open as Saved.** The places show as text with an **Edit** button; **Cancel** throws away unsaved changes.
- **Editing warns when later races exist.** `GET /api/race/:id/later-races` lists races in the same division created after this one from its results (its next stage, or a dead heat or run-off). The app shows them while editing a scored heat. It's only a warning: advancement isn't redone.
- **Keyboard first.** On a heat's page the cursor starts in the first place field, Tab moves between fields, and Enter does **Save and next heat**. The round's last heat hides that button and Enter just saves it. On a race's page Enter saves the heat without leaving the page.

## Consequences

- A failed save leaves the heat as it was, and the scorer sees why and keeps what they typed.
- Scorers can't save part of a heat. A heat with a car that didn't run still needs a place for every car.
- Correcting a heat after the next stage exists doesn't change who is in it. To fix a result that would change advancement, delete and recreate the later race.
- Still to do for #88: the current-heat pointer (needs a migration) and tablet sizing, in a second PR. Tap-in-finish-order entry is deferred to #167 as a nice-to-have.

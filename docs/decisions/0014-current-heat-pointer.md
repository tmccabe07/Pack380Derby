# 14. Keep a "current heat" pointer on the server

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #88

## Context

Issue #88 asks for a persistent "current heat" pointer on the server, moved forward by the scorer, so displays (a projector or kiosk) can show the heat on the track. Decision 0013 covered the first part of #88 and left the pointer and tablet-sized controls for a second PR.

## Decision

- **Stored on the competition settings row.** `CompetitionConfig` gets two nullable columns, `currentRaceId` and `currentHeatId`, so the pointer survives a server restart mid-event the same way the lane setup does (decision 0002). Changing the pointer only touches those columns, and changing settings doesn't touch the pointer.
- **Moved automatically by "Save and next heat".** After saving a heat, the app points the current heat at the next one, then opens it. Plain **Save Heat**, opening a heat, and saving the round's last heat don't move it.
- **"Now racing" for the first heat of a round.** A heat's page shows organizers a **Now racing** button that points the current heat at that heat; when it already is current, the button is replaced by a "● Now racing" badge. The scorer presses it for heat 1 of each round, or to bring back a heat being re-run. Opening a heat doesn't move the pointer, so an organizer looking around doesn't change what the display shows.
- **Readable by anyone signed in.** `GET /api/competition/current-heat` returns the race and heat with each car's lane, car name, racer name and result, so a display needs only this one call. It works with the participant password. `PUT /api/competition/current-heat` is organizer only and returns 404 for a heat that doesn't exist.
- **A missing heat reads as none.** If the current heat's race is deleted, `current` is null rather than an error.
- **Scoring doesn't wait on the pointer.** If moving it fails, the scorer still goes to the next heat; the display stays on the old heat until the next move.
- **Tablet-sized controls.** Place inputs and the scorer's buttons are at least 48px tall with larger text, on both the race page and the heat page.

## Consequences

- No display reads the pointer yet; the projector display is #90. Displays poll `GET /api/competition/current-heat`.
- The scorer has to remember **Now racing** at the start of each round; until then the display stays on the previous round's last heat.
- The pointer can point at a heat in any division or stage; it's whatever the scorer last moved to.
- Tap-in-finish-order entry remains deferred to #167.

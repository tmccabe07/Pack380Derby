# 15. "Now racing" projector display

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #90

## Context

Spectators couldn't tell whose car was on the track. Issue #90 asks for a projector page that shows the current heat's cars large, in lane order, follows the current-heat pointer from #88 (decision 0014), and needs no one at the display machine.

## Decision

- **A page with no app chrome.** `/display/now-racing` has a black background and no sidebar. Everything is sized in viewport units so the same layout fits 720p and 1080p projectors.
- **Signed in with the participant password.** The projector laptop logs in once; the participant password is kept in local storage, so it stays signed in for the event. The page shows racer names, so it isn't open without a password.
- **Polls every 2 seconds.** It reads `GET /api/competition/current-heat`, and the next heat from `GET /api/race/:raceId/heat/:heatId/next`. No server changes.
- **Big tiles for the heat on the track.** One tile per usable lane, lane 1 on the left: car photo (or the car number if there's no photo), car number, car name, and racer first name with last initial. Lanes without a car show as empty.
- **Places flash, then stay in a strip.** "Save and next heat" moves the pointer as soon as a heat is saved. When the pointer moves, the display reloads the heat it was showing; if it's now scored, its places fill the big tiles for 6 seconds, then the new heat shows. The finished heat's places stay in a **Last heat** strip at the bottom until the next heat is saved. A heat saved without the pointer moving (the round's last heat) flashes too.
- **On deck.** A strip next to Last heat shows the next unscored heat in the same round and division, in lane order, or "End of round".
- **Between rounds.** When the current heat is scored and the round has no heat left, the big area rotates every 8 seconds: the division's provisional standings for the round (top 10), then three car photos, then the standings again.
- **Photos load once.** Car photos are large base64 strings, so each one is fetched once and kept for as long as the page is open, not on every poll.

## Consequences

- When the display opens partway through a race, or after a refresh, the Last heat strip shows the latest fully scored heat before the current one in the same race. On heat 1 of a race it can't look back into the previous race, so the strip stays empty until the next save.
- Plain **Save Heat** doesn't move the pointer, so the display keeps showing the saved heat, with its places, until the scorer moves on. A "Next heat" button for saved heats is a follow-up.
- Standings need car and racer names, which the results API doesn't return yet (#89), so the display loads the division's cars once when a round ends.
- Places on the display may lag the scorer by up to 2 seconds plus loading time.
- The 1920×1080 screenshot test checks layout (no scrolling, every tile on screen, large car numbers) and attaches screenshots, but doesn't compare pixels. A saved-image comparison can be added once Playwright runs in CI.

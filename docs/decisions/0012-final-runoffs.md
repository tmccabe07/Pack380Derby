# 12. Break every tie in the final with a run-off

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #87

## Context

Dead heats existed only for advancement: a tie that spans the cutoff for the semifinal or the final gets a dead heat for just the tied cars. The final had no tiebreaker, so two finalists on the same total stayed tied, and the leaderboard numbered them 3 and 4 in whatever order the scores sorted.

Issue #87 also proposed letting a division that fits in one heat go straight from the preliminary to the final, and asked that dead heats only be created when a tie spans the cutoff.

## Decision

- **Every division runs every round.** If the competition runs preliminary, semifinal and final, a 6-car division does too; its semifinal is a real second race. The server never skips a round on its own. Configuring a division to skip the semifinal is tracked in #164 for after the derby.
- **Advancement dead heats are unchanged.** The existing rule already creates one only when a tie spans the cutoff. Unit tests now cover ties above, below and across the cutoff.
- **Every tie in the final gets a run-off**, not only podium places, so every finalist has a definite place. A new stage, `FINAL_DEADHEAT = 60` ("Final Run-off" in the app), holds them. `raceType` is an integer column, so no migration is needed.
- **Asking for the final again creates the run-off**, the same way asking for the next stage again uses a dead heat. Once a division has a final, `POST /api/race` with `raceType` 30:
  - returns 400 naming the heats if the final or an earlier run-off isn't fully scored;
  - otherwise creates one run-off race with a heat per group of still-tied cars, so cars only race the cars they're tied with;
  - returns 400 if there are no ties left.
- **Run-offs only order cars that tied.** Standings sort by final total; for cars with the same total, the oldest run-off they both raced in decides, then the next if that one tied too. A run-off never moves a car past one with a better final total.
- **The app says when a run-off is needed.** `GET /api/race/final-status/:racerType` reports the next step for a division's final (score it, score the run-off, create a run-off, or done), the unbroken ties with car and racer names, and which places each run-off heat decides. The app shows a notice on the final's and run-off's race pages and on the Final leaderboards, listing each tie; organizers get a **Create run-off** button.
- **Run-off heats are labelled with the places they decide**, e.g. "Run-off for places 1–2", on the race page and the printed heat sheet. The label comes from the standings using only earlier run-offs, so it stays the same after the heat is scored.
- **The dashboard has a Final Run-off leaderboard** under each division's Final. It lists run-off results heat by heat with the places each heat decides, not as one ranking, because every run-off heat has its own winner.
- **The final leaderboard shows places.** `GET /api/results` with raceType 30 returns results in run-off order with a `place` field. Cars still tied share a place, and the next car's place skips (1, 2, 3, 3, 5).

## Consequences

- After the final, an organizer may need to run one more heat per division before announcing places. The notice's **Create run-off** button, or selecting **Final** again on the Create Race page, creates it; the run-off appears on the Races page as "Final Run-off".
- Ties are most likely when the final runs as more than one heat (for example 6 finalists on 5 usable lanes race as 3 + 3): every place in one heat ties with the same place in the other. A final run as one heat can't tie.
- If a run-off ties again, selecting Final again creates another run-off for the cars still tied.
- A tied group bigger than the usable lanes is split into balanced heats and compared on its total across them. With a 6-lane track this needs 6 or more finalists all on the same total.
- The final leaderboard keeps the server's order instead of re-sorting by score; other leaderboards are unaffected.
- Best of the Rest is unaffected: it already leaves out every finalist, including their run-off lanes.

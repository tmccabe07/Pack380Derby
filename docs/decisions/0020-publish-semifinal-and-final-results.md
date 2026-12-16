# 20. Semifinal and final results stay hidden until the organizer publishes them

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #97

## Context

Last year the announcer worked out awards by hand and announced wrong names, while families could already read live standings. Issue #97 also asked for a configurable one-award-per-scout rule, a presentation mode and an announcer sheet. The one-award rule and presentation mode are dropped (see Not doing); the announcer sheet is built.

## Decision

- **Preliminary results are always public.** They are provisional and only decide who advances.
- **Semifinal and final totals and places are hidden from participants until the organizer publishes them**, per division (cub, sibling, adult) and per round. Organizers always see everything.
- **The server enforces it.** `GET /api/results` leaves unpublished rounds out of every total for participants (semifinal dead heats go with the semifinal, run-offs with the final), so an aggregate query can't reveal them. `GET /api/results/best-of-the-rest/:rank` returns nothing until Best of the Rest is published. `GET /api/race/final-status/:racerType` hides ties and run-off places until the final is published.
- **Individual heat results stay visible.** People at the track watch each heat finish; only cumulative totals and places are gated.
- **Publishing needs a settled round.** `PUT /api/publication/:racerType/:stage` (20 or 30, organizer only) is refused while the round doesn't exist, has unscored heats, or (for the final) has ties that need a run-off. Unpublishing is always allowed.
- **Best of the Rest has its own switch** (`cub:best`, `PUT /api/publication/best-of-the-rest`), one for all six cub ranks, with its own Publish button on `/results`. Publishing the semifinal and final doesn't reveal it. It is refused until the cub semifinal and final are fully scored and any run-off is done.
- **Ties in Best of the Rest are shown as ties and settled by the organizer.** Cars tied on stage and total are all returned and labelled Tied, not numbered 1, 2. There is no run-off for it: the organizer settles the tie however the pack decides (for example an extra heat) and chooses the winning car per rank on `/organizer/results` (`PUT /api/publication/best-of-the-rest/winner/:rank`, saved in `CompetitionConfig.bestOfTheRestWinners`). Publishing is refused while a rank is tied with no winner chosen. Families see only the chosen car. A choice is ignored if its car stops being tied, which blocks publishing again.
- **The state lives in `CompetitionConfig.publishedResults`** as keys like `cub:30`, so backup and restore carry it without a new table.
- **The projector display (`/display/now-racing`) is the presentation mode.** Between rounds it shows only car photos and "results coming soon" until the round is published, then shows the standings on the next slide. No separate presentation mode.
- **A printable announcer sheet** at `/organizer/announcer` (organizer only, linked from Publish Results and Voting Results) lists each division's final, Best of the Rest per rank and People's Choice per category as Car (Racer). It reads the same endpoints as the two screens below, so its names match what families see. It also shows rounds not yet published, labelled provisional, so the announcer can prepare, and flags unsettled ties instead of naming a winner.
- **Two screens.** `/results` shows everyone, organizers included, only what is published: each division's final, Best of the Rest and People's Choice winners. `/organizer/results` ("Publish Results" in the organizer sidebar) shows each division's semifinal and final, and Best of the Rest, with their results, a provisional or published label and the Publish button. People's Choice stays on Voting Results. The Publish buttons appear only on that screen; the dashboard leaderboards are read-only.

## Not doing

- **A configurable one-award-per-scout rule.** The pack's rule may not carry forward, and People's Choice already has an organizer override (decision 0019).
- **A separate presentation mode.** The display above covers it.

## Consequences

- Participants' aggregate totals (for example `include=lion`) cover only public rounds until semifinals and finals are published.
- Rescoring a published round changes what families see right away; unpublish first if that matters.
- With no one-award-per-scout rule there is no precedence between speed and design awards, so a scout can win more than one award. `/organizer/results` is the awards screen; a separate awards page isn't needed.

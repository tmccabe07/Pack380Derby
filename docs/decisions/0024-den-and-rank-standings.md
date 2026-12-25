# 24. Den and rank standings average each cub's pack position

- **Status:** Accepted
- **Date:** 2026-12-25
- **Issue / PR:** #108

## Context

Younger scouts lose interest once their own car is out. A team score keeps them invested. Results are places, not times, and families must not learn a semifinal or final outcome before the organizer publishes it (decision 0020).

## Decision

- **Every cub who has raced gets one pack position:** finalists first (run-offs applied), then the other semifinalists (dead heat breaks a tie), then everyone else by average preliminary place. Tied cubs share a position.
- **A den's or rank's score is the average of its members' positions**, lowest first. Averaging places across stages was rejected: places are harder to earn in a final, so advancing would hurt a den.
- **Every den with a racer is listed**, however small. Each shows how many have raced out of those with a registered car ("1 of 6"), so a low count during a round explains itself.
- **Cubs only.** Siblings and adults have no den. "5" and "Den 5" are the same den. A cub with no den still counts for their rank.
- **A semifinal or final counts only once published**, for organizers too, so every screen shows the same standings (`GET /api/results/dens`).
- **Where they show:** the dashboard (labelled provisional until both cub rounds are published), `/results` once the cub final is published (no switch of their own), and the projector between rounds of any division.

## Consequences

- A den with one fast scout can top the standings.
- Publishing or unpublishing a cub round changes the standings right away.
- Pack standings wait for a pack field (#103).

# 22. Preliminary rounds use lane rotation, three rounds by default

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #98

## Context

Each preliminary round used to be shuffled independently. In a three-round test with 60 cars, 26 cars ran the same lane twice and one ran it three times, and families questioned lane fairness at the last event.

## Decision

- **Lane rotation is the default for preliminary races.** One request creates every round, so the print sheet covers the whole stage. While rounds are at most the lane count, no car runs a lane twice; with rounds equal to lanes, every car runs every lane once. Past that, repeats are unavoidable and are spread as evenly as possible rather than failing.
- **Three rounds per car is the default** for the January 30 derby: about 60 minutes for 60 cars on 6 lanes at 2 minutes per heat (2 rounds is about 40 minutes, one per lane about 120). The organizer can change it from 1 to 12 on the Create Race form.
- **One batch per division.** Creating rotation rounds is refused (409) if the division already has preliminary races, because a second batch would be scheduled blind to the first. To start over, delete the races; to add a late entry, regenerate.
- **Random mode stays.** `laneMode: "random"` (or leaving it out in an API call) creates one independently shuffled race as before.
- **How it works** (`server/src/race/scheduling/lane-rotation.ts`): a min-cost flow picks every car's lane each round, with cost growing with how often the car used that lane. Cars on the same lane are then placed in different heats, and same-lane swaps between heats reduce repeat opponents and cars running in the last heat of one round then the first of the next. Swaps never change a lane or a heat's size. Back-to-back and repeat opponents are best effort; the lane guarantee is not.
- **Late entry:** `POST /api/race/regenerate-preliminary` deletes the division's unscored preliminary rounds and rebuilds them for every current car. Scored rounds stay and count as history, so no car is given a lane it already ran. It is refused once a later stage exists.
- **Empty lanes are only loosely rotated.** When cars don't divide evenly into full heats, the spare car each round goes to the lanes that have carried the fewest cars, as a soft preference, so the same lane shouldn't be short every time. Which heats are short is not rotated: heat sizes come from `buildBalancedHeats`, so the short heats are always the last ones in a round. We accepted this because a short heat only means fewer opponents and a longer wait, and the January field (60 cars on 6 lanes) divides evenly. Neither behaviour is covered by a test.
- No schema change: rounds are still separate races, numbered by creation order (decision 0021).

## Consequences

- Regenerating can't help a round that is already partly scored; it counts as scored.
- A car added late may have fewer rounds of history than the rest, so only the regenerated rounds are rotated for it.
- There is no button for regeneration yet; organizers use `/api/docs` until it is worth building.

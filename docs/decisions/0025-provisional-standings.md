# 25. Cars with heats still to run get no place

- **Status:** Accepted
- **Date:** 2026-12-25
- **Issue / PR:** #89

## Context

Standings add up each car's places, and the lowest total is best. While a stage was under way, a car with fewer heats run had a smaller total and ranked above cars that had run all of theirs.

## Decision

- While a stage has heats without every place entered, its leaderboard says "Provisional: N of M heats run".
- A car with heats still to run is listed after the others, with no place and "N of M heats run". Unfinished cars are ordered by heats run, then total.
- The projector's standings leave unfinished cars off.
- Averaging the places run was considered. It would rank every car, but families would find it harder to follow than a total.

## Consequences

- Early in a stage few cars, or none, have a place.
- A no-show stays unfinished until the organizer enters last place for them (see [0008](0008-unscored-lanes-block-advancement.md)).
- Advancement is calculated separately and hasn't changed.

# 27. The organizer lists each year's dens and their ranks

- **Status:** Accepted
- **Date:** 2026-12-25
- **Issue / PR:** #206

## Context

Den was free text with no link to rank. A den moves up a rank every year, and the person at check-in may not know which den is which rank.

## Decision

- **One list, on the competition settings** (`CompetitionConfig.dens`): a den number and its one rank. Backup and restore already carry that row.
- **`Racer.den` stays text**, holding the den number. There is no foreign key, so editing the list never changes racers already entered.
- **Every cub needs a den.** With a list, the den must be on it and the rank must match. A CSV row with a blank rank takes the den's rank.
- **With no list, any den text is accepted**, so check-in isn't blocked before the organizer sets dens up.
- **Pick rank, then den.** The den dropdown shows that rank's dens.
- Siblings and adults have no den.

## Consequences

- The list has to be updated every year.
- A cub whose stored den or rank no longer matches the list can't be saved until it is corrected, even to fix their name.
- Named dens can't be listed, only numbered ones.

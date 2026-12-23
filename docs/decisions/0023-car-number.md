# 23. Cars have a car number separate from the database ID

- **Status:** Accepted
- **Date:** 2026-12-23
- **Issue / PR:** #93

## Context

The number written on each car was its database ID. Deleting a car and registering it again at check-in gave it a new, higher ID, which left gaps in the numbering and in the staging trays.

## Decision

- **`Car.carNumber`** is a whole number from 1 up, with a unique index. It is the only number people see: print sheets, the now-racing display, lists, leaderboards, voting and the announcer. IDs stay in URLs and API calls.
- **Unique across all divisions** (cub, sibling and adult share one sequence). A number is never repeated between divisions.
- **Assigned at registration as the lowest free number**, starting at 1. Deleting a car frees its number for the next car registered, even mid-event. Two check-ins at once are safe: the unique index rejects a duplicate and the server picks again.
- **Only organizers set or change it.** Every route that creates or updates a car is organizer only (0007). Setting a number that is taken returns 409.
- **Existing cars keep the number they carry:** the migration sets `carNumber = id`. Backups and exports made before this change have no car numbers, so restoring or loading them numbers each car by its ID.
- **Deleting a car asks for confirmation and suggests editing instead**, and says which number it frees.
- **CSV import takes no car number column.** Imported cars are numbered automatically, so the header is unchanged.

## Consequences

- **No swap action.** Swapping two cars' numbers isn't supported: the unique index means one car must first move to a spare number. An organizer does that by hand with the edit form. A swap button isn't worth building before the derby.
- Reusing a number means a deleted car's number can later belong to a different car. Results for the deleted car are deleted with it, so nothing in the database ends up with two cars under one number. Paper records outside the app are not covered.
- Anything that shows a car to a person needs `carNumber` in the API response it reads from.

# 21. A round is the nth race of a stage and division; heats are shown 1-based

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #92

## Context

Screens worded races and heats their own way. Some showed "Heat 0" because heat IDs are stored 0-based. The Races screen labelled sibling and adult races "Rank Cub" and "Cub Heats": it printed the race's `rank` field (which defaults to cub) and grouped heats by the racer's den rank, falling back to cub for racers with no rank. The highlight of the signed-in racer's car was read once at render and went stale after switching racers.

## Decision

- **A round is a race.** The pack can create several races for the same stage and division, for example three Cub Preliminary races, each with its own heats. "Cub Preliminary, Round 2" is the second Cub Preliminary race: its position among races with the same stage and division, counted in creation (id) order. Nothing about rounds is stored; it is computed from the list of races.
- **One formatter** (`app/src/lib/utils/race-labels.ts`) words race titles ("Cub Preliminary, Round 2"), divisions and heat numbers for every screen and the print view.
- **Heats are shown 1-based.** The stored heat ID stays 0-based; only the formatter adds 1. No screen shows "Heat 0".
- **A race's division comes from the race's `racerType`,** never from a racer's den rank. On the Races screen, sibling and adult heats group under their division; den ranks only group cub races.
- **The highlight follows the signed-in racer.** One hook (`useLoggedInCarId`) reads the stored car and updates when `RacerLoginSelect` changes it. Each racer has one car (decision 0017), so one ID is enough.

## Consequences

- Deleting an earlier race renumbers the later ones in the same stage and division (Round 3 becomes Round 2), so printouts can go out of step with the screen. Acceptable: deleting a race is rare and organizer-only.
- The projector display's title still has no round number: it follows the current-heat pointer and doesn't load the race list. It uses the same division, stage and heat wording.

# 5. Store a sibling's or adult's rank as their racer type

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #139

## Context

Every racer has a `rank` and a `racerType`. Rank only means something for cubs (lion through aol). Different parts of the system had different ideas about what rank a sibling or adult should have:

| Where | Rank for siblings and adults |
|---|---|
| App racer form (`RacerForm.tsx`) | `sibling` / `adult` |
| API create-racer validation (`CreateRacerDto`) | allows `sibling` / `adult`, rejects `N/A` |
| Racer CSV import, before #139 | allowed only `N/A`, and a lowercase bug rejected even that |
| Blank placeholder racers created during heat generation | `N/A` |
| `server/test/fixtures/racer_small.json`, anonymized from a real export without changing ranks | empty string |

Because of the import bug, siblings and adults couldn't be imported from a spreadsheet at all.

## Decision

- The rank of a sibling or adult is their racer type: `sibling` or `adult`. This matches what the app's racer form already stores.
- The racer CSV import accepts the same ranks as the API, in any case. For a sibling or adult row, `N/A` or a blank rank is stored as the racer type, so spreadsheets that leave rank empty or write `N/A` still import. Cubs must have a scout rank.
- Existing data is not changed by this decision.

## Consequences

- Siblings and adults imported by CSV get the same rank as those added in the app.
- The data is still inconsistent in other places. Follow-up work:
  - Racers already in a database may have an empty or `N/A` rank (the real export behind the fixture has empty ranks). A one-off data fix would update them to their racer type, after checking what the app displays for each.
  - Blank placeholder racers use rank `N/A`. They're excluded from results by name, so this is harmless today, but their rank could follow this rule too.
  - The API rejects `N/A` and blank while the CSV import accepts them. That's deliberate, because the CSV comes from spreadsheets, but the two could share one validation function.
  - The results `rank` filter only accepts scout ranks, so siblings and adults can't be filtered by rank. Use the racer type filter.
- New code that sets or checks a sibling's or adult's rank should follow this record.

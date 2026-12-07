# 9. Represent empty lanes without placeholder cars

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #86

## Context

Race generation fills every usable lane in every heat. When the cars don't divide evenly, it used to fill the spare lanes with placeholder racers and cars named "blank", one new pair per empty lane per race. They piled up, every query had to filter them out by name, and scorers had to type a place for an empty lane. Validation wanted places 1 to the number of lanes, so a blank could take a place ahead of a real car and push that car's score up.

The placeholders were originally there so heats could fill the track. That doesn't need a placeholder: heat sizes are worked out before any lanes are filled (see `buildBalancedHeats`), so the same heats and lanes come out either way.

## Decision

- **An empty lane is the absence of a `HeatLane` row.** Race generation splits cars into balanced heats as before, then puts each heat's cars on a random choice of the usable lanes. It no longer creates racers or cars.
- **Empty lanes are worked out for display**, as the usable lanes from the current competition config that have no row in the heat. The race, heat and printed heat sheet pages show them as "empty", with no place input. A car on a lane that's no longer usable is still shown.
- **Places run from 1 to the number of cars in the heat.** A heat with two empty lanes on a 6-lane track accepts places 1 to 4.
- **A data migration deletes existing placeholders** and the heat lanes and votes that point at them. A row is a placeholder only if every field matches what race generation wrote (racer: name `blank`, den and rank `N/A`; car: name `blank`, weight `0`, year 9999, image `blank`), so a real scout named "Blank" is kept.
- **`load-db.ts` skips placeholders in older exports.** Racer and car rows are matched on the same fields. Heat lane and vote rows are skipped when their car isn't in the car table, which is why cars have to be loaded first.
- Every `name != 'blank'` filter is removed, from the server and the app.

## Consequences

- Scoring only ranks real cars. A car in a smaller heat can finish no worse than the number of cars in it, so it has a slight edge over a car in a full heat. Heat sizes differ by at most one, so the effect is small. Before this change a blank could also be ranked last, so the edge partly existed already.
- For a no-show (see 0008), "last place" is now the number of cars in the heat, not the number of lanes.
- Past races lose their placeholder lanes; their heats show those lanes as "empty". Real results are unchanged.
- The usable lanes aren't saved on each race. If they're changed after races are generated, older heats can show the wrong lanes as empty. The cars and results are still right.
- The heat-lane CSV import and the `load-db.ts` skip are the only ways placeholders could come back. Load-db handles it; a CSV with placeholder rows would need its rows removed by hand.
- The 0005 follow-up about the rank of placeholder racers no longer applies. In 0008, the point that "blank filler cars don't count" is superseded: there are no filler lanes left to skip.

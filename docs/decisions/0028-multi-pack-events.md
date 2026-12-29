# 28. In a multi-pack event, pack replaces den

- **Status:** Accepted
- **Date:** 2026-12-29
- **Issue / PR:** #103

## Context

A district race has racers from several packs. Den numbers only mean something inside one pack: two packs can both have a Den 5, and our den list (decision 0027) says nothing about another pack's dens.

## Decision

- **One setting, `CompetitionConfig.multiPack`, off by default.** It sits with the other competition settings until there is an Event entity (#102).
- **When on, cubs need a rank and a pack, not a den.** The den list isn't checked and den fields are hidden. This is an exception to "every cub needs a den" in decision 0027.
- **Den standings are left out**, because den numbers repeat across packs. Rank standings stay. Results and heats carry the pack instead of the den.
- **Filtering results by pack keeps each car's place among all packs.** Awards by pack belong to #104.
- **Stored dens are kept**, so turning the setting off brings them back.
- **`Racer.pack` is typed text**, with the packs already entered offered as suggestions. "380", "Pack 380" and "#380" are stored as `380`.
- **Siblings and adults may have a pack but don't need one.** A district event doesn't use those divisions; removing them is #104.
- **CSV import takes an optional `pack` column**, so existing files still work.

## Consequences

- Cubs entered before the setting was turned on have no pack, and can't be saved until one is added.
- Check-in asks for the missing pack when such a cub is chosen, and saves it with the registration.
- Packs with names rather than numbers are split by spelling differences.
- Pack standings are not included.

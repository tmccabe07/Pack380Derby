# 30. Car weight is a number, at most 5.00 ounces

- **Status:** Accepted
- **Date:** 2027-01-01
- **Issue / PR:** #221

## Context

Weight was free text, so nothing stopped a typo or a car over the limit.

## Decision

- `Car.weight` is a `Float`, in ounces.
- A new or edited weight must be above 0 and at most 5.00, with no more than 3 decimal places. There is no organizer override, and the limit covers cub, sibling and adult cars.
- Restoring an older backup or export converts text weights (`"4.9"`, `"5oz"`) and does not apply the limit.

## Consequences

- A car over the limit can't be registered until it is trimmed.
- A stored weight over the limit is kept, but must be corrected the next time that car is edited.
- A weight that isn't a number, other than a trailing "oz", makes the migration or restore fail.

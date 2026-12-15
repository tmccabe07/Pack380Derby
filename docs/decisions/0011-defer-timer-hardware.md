# 11. Defer timer hardware integration

- **Status:** Accepted
- **Date:** 2026-12-15
- **Issue / PR:** #106

## Context

Issue #106 proposed buying a finish-line timer with a documented serial or USB protocol and adding a small bridge on the track laptop that posts each heat's times to the API, so the scorer confirms times instead of typing them. At the 2026-12-06 committee meeting, pack leadership was hesitant to add timer hardware before the January 30 derby, because it would also need thorough testing. Leadership has since confirmed they will not move to a timer-based system for this derby.

## Decision

- **No timer hardware for the 2027 derby.** Scoring stays as it is: the scorer enters each heat's places by hand in the app.
- **#106 is closed as deferred, not rejected.** The idea can be reopened for a later derby.

## Consequences

- No timer is bought and no bridge process is built or tested before January 30.
- The finish-line unit's own display remains the source for places; the scorer keeps entering them manually, with no risk from new hardware on race day.
- Recording finish times and a scoring-mode setting (#99) is a separate issue and is not affected.
- If timers are revisited, the open question is still which timer to buy, and the work needs a full test pass well before the event.

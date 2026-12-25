# 26. Screens reload when the data version changes

- **Status:** Accepted
- **Date:** 2026-12-25
- **Issue / PR:** #89

## Context

Families had to reload the page to see new results. The dashboard takes about 15 requests to fill, so having every phone repeat them every few seconds would load the server heavily on race day.

## Decision

- `GET /api/data-version` returns a stamp that changes after any write through the API, except casting a vote.
- Each open tab asks for it every 3 seconds, and reloads its leaderboards, race pages and heat lists only when it changes, plus once a minute. Hidden tabs ask nothing.
- A refresh keeps the current screen until new data arrives, and leaves places a scorer is typing untouched.
- The stamp is kept in memory, which assumes one API server.

## Consequences

- A change made outside the API, such as a script or a direct database edit, shows within a minute.
- Running more than one API server would need the stamp kept in the database.
- A new screen that shows results should use `useRefreshKey()`.

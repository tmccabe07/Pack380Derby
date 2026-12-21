# 2. Persist competition configuration and update lanes in one request

- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue / PR:** #76

## Context

The lane count, usable lanes, and semifinal and final multipliers were kept only in server memory. A server restart during the derby would silently reset them to the defaults (6 lanes), and the next heats generated would use lanes the track doesn't have.

The settings could also be changed through 15 overlapping routes (`laneconfig`, `total-lanes`, `usable-lanes`, `semifinal-multiplier`, `final-multiplier`, each with separate POST and PUT routes). The competition page saved lanes by sending a `total-lanes` request and a `usable-lanes` request at the same time. Usable lanes depend on the lane count, so the server could check them against the old count if the requests arrived in the wrong order. For example, changing from 4 to 6 lanes could be rejected.

## Decision

- Store the settings in a single-row `CompetitionConfig` table. The server loads it on startup and saves every change to the database before using it. It keeps an in-memory copy so heat generation can read settings without a database call.
- Make `GET` and `PUT /competition/config` the one way to read and change settings. `PUT` takes a partial update, and the server checks the lane count, usable lanes, and multipliers together.
- Usable lanes must be between 1 and the lane count. If the lane count is lowered without a new list of usable lanes, lanes above the new count are dropped. This keeps the earlier behavior.
- A multiplier is the number of full heats that advance: `numLanes × multiplier` cars move on to the next round. For example, with 6 lanes and multipliers of 2 and 1, a field of 24 cars sends 12 to the semifinal and 6 to the final. A field of 12 sends 6 to each, because only one heat's worth advances when the field fits in that many heats. The count uses the total lane count, not the usable lanes, so losing a lane doesn't change how many cars advance. Multipliers are stored as integers and must be 1 or more.
- Validation messages are written for volunteers: they say what's wrong and how to fix it, for example "Lane 6 isn't on a 5-lane track. Usable lanes must be between 1 and 5. Remove lane 6 or increase the number of lanes." The server's request-validation messages use the same wording, kept together in `server/src/competition/competition.messages.ts`. The app shows the server's message next to the form that failed, keeps what was typed, and doesn't replace the page.
- The competition page saves the lane count and usable lanes in one `PUT /competition/config` request, so the two can't be checked out of order.
- The old routes remain as deprecated aliases until the rest of the app is switched over. They now persist too.

## Consequences

- Settings survive a server restart. An integration test (`server/test/competition-config.e2e-spec.ts`) covers this. It runs against a local database because CI has no database.
- Usable lanes outside the lane count are rejected with a 400. Before, a list like `5,6` on a 4-lane track was accepted if it wasn't too long.
- Fractional multipliers are rejected with a 400. Before, the API accepted values like 1.5, which could produce a partial car count (for example 7.5 with 5 lanes) and crash when building the next round. The competition page's inputs already only allow whole numbers.
- New validation on these settings should follow the same pattern: write the message for a volunteer and let the app display it. #127 applies it to Voting Categories.
- The old routes were removed in #123 once the app had switched over. `GET` and `PUT /competition/config` are now the only way to read and change these settings, so lanes can no longer be validated out of order.
- Database changes need a migration (`server/prisma/migrations/*_competition_config`).

# Decision records

Short records of significant project decisions and why they were made.

- One file per decision: `NNNN-short-title.md`, numbered in order.
- Sections: Status, Date, Issue / PR, Context, Decision, Consequences.
- Don't rewrite an accepted record. To change a decision, add a new record and mark the old one `Superseded by NNNN`.

| # | Decision | Status |
|---|----------|--------|
| [0001](0001-remove-mcp-server.md) | Remove the sample MCP server | Accepted |
| [0002](0002-persist-competition-config.md) | Persist competition configuration and update lanes in one request | Accepted |
| [0003](0003-line-endings.md) | Use LF line endings in every checkout | Accepted |
| [0004](0004-lint-in-ci.md) | Run lint in CI and fail on warnings | Accepted (server tests part superseded by 0006) |
| [0005](0005-sibling-adult-rank.md) | Store a sibling's or adult's rank as their racer type | Accepted |
| [0006](0006-server-tests-in-ci.md) | Run server unit tests in CI | Accepted |
| [0007](0007-organizer-and-participant-access.md) | Separate organizer and participant access on the server | Accepted |
| [0008](0008-unscored-lanes-block-advancement.md) | Unscored lanes are null and block advancement | Accepted (blank filler part superseded by 0009) |
| [0009](0009-empty-lanes-without-placeholders.md) | Represent empty lanes without placeholder cars | Accepted |
| [0010](0010-voting-honor-system.md) | Keep the honor system for voting | Accepted |
| [0011](0011-defer-timer-hardware.md) | Defer timer hardware integration | Accepted |
| [0012](0012-final-runoffs.md) | Break every tie in the final with a run-off | Accepted |
| [0013](0013-save-heat-in-one-request.md) | Save a heat's results in one request | Accepted |
| [0014](0014-current-heat-pointer.md) | Keep a "current heat" pointer on the server | Accepted |
| [0015](0015-now-racing-display.md) | "Now racing" projector display | Accepted |
| [0016](0016-backup-and-restore-in-the-app.md) | Back up and restore from the app, into an empty database | Accepted |
| [0017](0017-one-car-per-racer.md) | Each racer registers one car | Accepted |
| [0018](0018-every-racer-can-vote.md) | Every registered racer can vote | Accepted |
| [0019](0019-peoples-choice-results.md) | People's Choice results: organizer publishes, public sees only the winner | Accepted |
| [0020](0020-publish-semifinal-and-final-results.md) | Semifinal and final results stay hidden until the organizer publishes them | Accepted |
| [0021](0021-race-rounds-and-heat-labels.md) | A round is the nth race of a stage and division; heats are shown 1-based | Accepted |
| [0022](0022-lane-rotation-scheduling.md) | Preliminary rounds use lane rotation, three rounds by default | Accepted |
| [0023](0023-car-number.md) | Cars have a car number separate from the database ID | Accepted |
| [0024](0024-den-and-rank-standings.md) | Den and rank standings average each cub's pack position | Accepted |
| [0025](0025-provisional-standings.md) | Cars with heats still to run get no place | Accepted |
| [0026](0026-auto-refresh.md) | Screens reload when the data version changes | Accepted |
| [0027](0027-configured-dens.md) | The organizer lists each year's dens and their ranks | Accepted |
| [0028](0028-multi-pack-events.md) | In a multi-pack event, pack replaces den | Accepted |
| [0029](0029-host-on-vercel-and-neon.md) | Host on Vercel with a Neon database | Accepted |
| [0030](0030-car-weight-number.md) | Car weight is a number, at most 5.00 ounces | Accepted |
| [0031](0031-car-photo-links.md) | Responses carry signed links to car photos, not the photos | Accepted |
| [0032](0032-photos-in-vercel-blob.md) | Keep photos in Vercel Blob, and leave them out of backups | Accepted |

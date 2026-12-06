# 7. Separate organizer and participant access on the server

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #75

## Context

The API had one shared token, and the app also shipped it as `NEXT_PUBLIC_DERBY_API_TOKEN`, so anyone could read it from the app's JavaScript. Organizer screens were shown by adding `?admin=true` to the URL. Anyone could add that, and the API accepted the same token for every request, so it didn't actually restrict anything.

## Decision

- **Two shared passwords, checked by the server.** `API_BEARER_TOKEN` stays and is now the participant password, so existing deployments keep working. `ORGANIZER_TOKEN` is new and is the organizer password, shared by organizers. The server won't start unless both are set and different.
- **Organizer only by default.** Any request that isn't a read (GET) needs the organizer password unless the route is marked `@ParticipantAllowed()`. Only casting a vote (`POST /api/voting`) is marked. A new route that changes data is therefore organizer only unless someone opts it in. A unit test lists every route and fails if participants can change data anywhere else.
- **Vote totals are organizer only.** Participants can read the voting categories and one voter's votes (`GET /api/voting/voter/:voterId`), which the voting page uses to show what someone has already voted for. Other vote reads are marked `@OrganizerOnly()`.
- **The server decides the role.** `GET /api/auth/me` returns the role of the password presented. The app calls it at login and uses the answer to show or hide organizer controls. The `?admin=` toggle is gone.
- **No token in the app's code.** `NEXT_PUBLIC_DERBY_API_TOKEN` is removed. The app sends only the password typed at login. Passwords are read only from the `Authorization` header, never from the URL (the `?password=` login shortcut is also gone).
- **Constant-time comparison.** Both tokens are hashed with SHA-256 and compared with `crypto.timingSafeEqual`, so neither the time taken nor the token length gives anything away.
- **Where the app keeps the password.** The organizer password goes in sessionStorage, so it's forgotten when the tab or browser closes. Check-in laptops may be shared. The participant password goes in localStorage so families on phones stay logged in. It's shared with everyone anyway.
- **CORS stays `*`.** #75 asked to restrict CORS to the app's origin, but restricting origins broke the deployed app before. Because the API is authorized by a header the app adds, not by cookies, another site can't make requests as a logged-in user, so an open CORS policy doesn't give it access. If we try restricting again, check the origin exactly: scheme, host, port, and no trailing slash.

## Consequences

- Deployments must set `ORGANIZER_TOKEN` on the server or it won't start.
- Everyone has to log in again once, since the app no longer has a built-in token.
- Voting is on the honor system: a participant chooses themselves before voting, and nothing stops them from choosing someone else, or from looking up someone else's votes. Fixing that needs personal logins, which is a separate decision.
- When you add a route that participants must be able to change data through, mark it `@ParticipantAllowed()` and update the expected list in `server/src/common/auth/access.spec.ts`.

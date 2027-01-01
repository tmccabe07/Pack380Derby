# Authentication Setup Guide

The API has two shared passwords, and the server decides what each can do:

| Role | Server setting | Can |
|------|----------------|-----|
| Participant | `API_BEARER_TOKEN` | Read schedules, races and results; cast votes; see their own votes |
| Organizer | `ORGANIZER_TOKEN` | Everything: create, edit and delete racers, cars and races; enter results; competition configuration; imports; bulk deletes; voting categories; vote totals |

Everyone logs in to the app with one of the two passwords. The app asks the server which role the password has and shows organizer controls only to organizers. The API enforces the same rules, so hiding a button isn't the only protection.

Why it's set up this way: [docs/decisions/0007-organizer-and-participant-access.md](docs/decisions/0007-organizer-and-participant-access.md).

## Setup

### 1. Generate two passwords

They must be different. For example:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

The participant password is shared with every family, so you can pick something easy to type instead. The organizer password should be long and random.

### 2. Configure the server

In `server/dev.env` (development) or `server/prod.env` (production):

```env
API_BEARER_TOKEN="participant-password"
ORGANIZER_TOKEN="organizer-password"
```

The server won't start if either is missing or if they're the same.

### 3. Configure the app

`app/.env` only needs the API's address:

```env
NEXT_PUBLIC_DERBY_API_URL="http://localhost:3000"
```

Don't put a password in the app's environment. Anything named `NEXT_PUBLIC_*` is built into the JavaScript every visitor downloads. The old `NEXT_PUBLIC_DERBY_API_TOKEN` setting is no longer used; delete it.

### 4. Restart both

```bash
npm run start:all   # from the repo root
```

## Logging in

- Open the app and enter either password. Organizers see an **ADMIN** badge and the Competition and Registration links.
- **Log out** is at the bottom of the sidebar. Use it to switch roles.
- The organizer password is kept only until the tab or browser closes. The participant password stays until you log out.
- Passwords are never accepted in the URL (for example `?password=...` or `?token=...`).

## Checking it works

```bash
# No password: 401
curl http://localhost:3000/api/racer

# Participant can read: 200
curl -H "Authorization: Bearer participant-password" http://localhost:3000/api/racer

# Participant can't change data: 403
curl -X DELETE -H "Authorization: Bearer participant-password" http://localhost:3000/api/racer/1

# Which role is this password?
curl -H "Authorization: Bearer organizer-password" http://localhost:3000/api/auth/me
# {"role":"organizer"}
```

In Swagger (http://localhost:3000/api/docs), click **Authorize** and enter a password without "Bearer ".

Automated checks: `npm run test:e2e` and `npm run smoke` in `server/` both test the access rules.

## Troubleshooting

- **"Incorrect password" at login:** the password doesn't match either server setting exactly. Check for extra spaces, and restart the server after changing `dev.env`.
- **"Can't reach the server":** check `NEXT_PUBLIC_DERBY_API_URL` and that the server is running.
- **Server won't start: "API_BEARER_TOKEN and ORGANIZER_TOKEN must both be set":** add the missing setting to the env file you're using.
- **403 "Organizer access required":** you're logged in as a participant. Log out and log in with the organizer password.

## Production

- [ ] Set both `API_BEARER_TOKEN` and `ORGANIZER_TOKEN` on the server, with values different from development.
- [ ] Remove `NEXT_PUBLIC_DERBY_API_TOKEN` from the app's environment and rebuild the app.
- [ ] Give the organizer password only to organizers.
- [ ] Use HTTPS, so passwords aren't sent in plain text.
- [ ] Never commit passwords.

## For developers

### Who can call what

| Route | Participant | Organizer |
|-------|-------------|-----------|
| Any GET, except the voting ones below | Yes | Yes |
| `POST /api/voting` (cast a vote) | Yes | Yes |
| Any other POST, PUT, PATCH or DELETE | No (403) | Yes |
| `GET /api/voting`, `/api/voting/:id`, `/api/voting/car/:carId`, `/api/voting/category/:categoryId`, `/api/voting/category/:categoryId/scores`, `/api/voting/category-with-votes` | No (403) | Yes |

Decorators in `server/src/common/auth/access.ts` change the defaults:

- `@ParticipantAllowed()` lets participants call a route that changes data.
- `@OrganizerOnly()` restricts a GET route to organizers.
- `@Public()` (`server/src/common/decorators/public.decorator.ts`) skips authentication entirely. Only the car photo route uses it, and checks the signature in the link instead ([decision 0031](docs/decisions/0031-car-photo-links.md)).

`server/src/common/auth/access.spec.ts` lists every route and fails if participants can change data anywhere other than `POST /api/voting`. If you add such a route on purpose, update its expected list. `server/test/auth.e2e-spec.ts` checks the same rules over HTTP.

### Error responses

| Status | Message | Cause |
|--------|---------|-------|
| 401 | `Missing authorization header` | No `Authorization` header |
| 401 | `Invalid authorization type` | Header doesn't start with `Bearer` |
| 401 | `Invalid bearer token` | Token matches neither password |
| 403 | `Organizer access required` | Participant token on an organizer-only route |


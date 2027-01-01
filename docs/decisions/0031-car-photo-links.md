# 31. Responses carry signed links to car photos, not the photos

- **Status:** Accepted
- **Date:** 2027-01-01
- **Issue / PR:** #111

## Context

Car photos are stored as base64 text in the car row, and every car list returned them. On Vercel a response can't exceed about 4.5 MB, so a full list would fail as cars are added, and Neon's free plan limits how much data leaves the database each month (decision 0029).

## Decision

- **Responses have `photoUrl`, never the photo.** Prisma leaves `Car.image` out of every query unless the query asks for it, and the database computes each photo's version hash, so a list doesn't read photos at all.
- **`GET /api/car/:id/photo` serves one photo**, and the browser keeps it. A new photo gets a new link, and the old link stops working.
- **Photos stay private, through signed links.** An `<img>` tag can't send the login password, so the route needs no password but does need the signature the server put in the link. The signing key comes from the organizer password and the database address. Links don't expire; changing either secret ends them all.
- **Saving a car** takes `image` as before: a data URI to set the photo, `""` to remove it, or nothing to keep it.
- **Photos stay in the database for now.** Moving them to Vercel Blob is the next step of #111 and won't change `photoUrl` for the screens.

## Consequences

- Anyone who is given a photo link can open that photo without a password.
- Each photo is a separate request, and so a separate function call on Vercel, the first time a browser shows it.
- The app loads photos without Next's image optimizer, which would keep a copy anyone could fetch.
- Backups still include photos, so they can still be too large to download or restore on Vercel; use the command-line export.

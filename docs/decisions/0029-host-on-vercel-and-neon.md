# 29. Host on Vercel with a Neon database

- **Status:** Accepted
- **Date:** 2026-12-31
- **Issue / PR:** none

## Context

The app needs a production host before the January 30 derby. It is a Next.js app, a NestJS API and a PostgreSQL database.

## Decision

- **One Vercel project with two services** (`vercel.json`): `/api/*` goes to `server/`, everything else to `app/`.
- **Neon (free tier) for PostgreSQL**, added through the Vercel Marketplace. Supabase was also considered; its free projects pause after a week without use. Turso is SQLite, which our schema doesn't use.
- **Migrations are run by hand** from the app admin's machine, not by the Vercel build.

## Consequences

- Race day depends on the venue's internet connection.
- Vercel Services is in beta.
- Vercel may run more than one API instance. The data version stamp (decision 0026) is kept in memory, so screens may then reload more often than needed, or show a change only at the once-a-minute reload.
- Vercel limits request and response bodies to about 4.5 MB, so downloading or restoring a backup with car photos in the app may fail.

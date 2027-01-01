# 32. Keep photos in Vercel Blob, and leave them out of backups

- **Status:** Accepted
- **Date:** 2027-01-01
- **Issue / PR:** #111

## Context

Decision 0031 stopped lists from carrying photos, but the photos were still in the database: they used its storage and transfer allowance, and made the backup file too big to download or restore on Vercel.

## Decision

- **A private Vercel Blob store** holds the photos when one is connected (`BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN`). The car row keeps their names (`photoKey`, `thumbKey`). Without a store, photos stay in `Car.image`, so local development, tests and a self-hosted server need nothing new.
- **Two sizes.** The browser makes an 800×600 copy and a 320×240 thumbnail and sends both through the API, well under Vercel's request limit.
- **The API still serves every photo** through the signed links of decision 0031. The store is never public.
- **Backups leave photos out** (this changes decision 0016). `scripts/export-photos.ts` saves them to a folder, and `scripts/import-photos.ts` puts them back on the cars with the same ids.
- **Replacing or deleting a car deletes its stored files**, as does `clear-db.ts` when it has the store's token.
- **Preview never shares production's store**, so testing there can't delete production photos. It has its own store or none.

## Consequences

- A backup on its own restores photos only if the files are still in the store. Export photos before clearing the database.
- Photos saved before the store was connected stay in the database until the car gets a new photo, or they are exported and imported.
- Going over a Blob limit on the free plan blocks the store for 30 days; cars then show no photo.
- `@vercel/blob` stays on version 2: version 3 is ES modules only, and the server is CommonJS.

# Organizer runbook

For the organizer and the app admin. Only the admin runs server commands.

**App address:** ____________________  **Admin (name and phone):** ____________________

## Before race day

1. Start from an empty event, or confirm the data is this year's.
2. **Competition** page: set lanes, race multipliers, dens (or multi-pack) and voting categories.
3. Import the roster: **Registration** → **Import Roster**. Importing the same file twice creates duplicates.
4. Print the role pages in this folder and fill in the addresses.
5. **Backup** → **Download backup**.

## Race day, in order

1. Set up the track, the projector ([display](display.md)) and the video camera for the finish.
2. Check in racers ([check-in](check-in.md)). Confirm the lanes still match the track.
3. **Close check-in.** Then **Races** → **+ Create Race**: Preliminary, one division at a time (cub, sibling, adult), **Lane rotation**, 3 rounds.
4. On each round's race page, **Print Heat Sheets** for the [backup scorer](backup-scorer.md).
5. Race and score ([scorer](scorer.md)).
6. Create the **semifinal**, race it, then the **final**, for each division. Print sheets each time.
7. **Publish Results**: publish each semifinal and final, then Best of the Rest. Publish People's Choice on **Voting Results**.
8. Print the [announcer sheet](announcer.md).
9. **Backup** → **Download backup**. Keep it private: it has real names.

Download a backup after each stage as well.

## Late entry

**Once any preliminary heat has a score, no late entries.** The app does not enforce this, so don't rebuild heats after scoring starts.

If nothing is scored yet, register the racer, then the admin either:

- calls `POST /api/race/regenerate-preliminary` with `{"racerType": "cub"}` (or `sibling`, `adult`) in the API docs (`/api/docs`), or
- deletes that division's preliminary races in the app and creates them again.

Then reprint the heat sheets.

## Ties

- **Tie for the last place to advance:** creating the semifinal or final makes a **dead heat** instead. Race and score it, then create the same stage again.
- **Tie in the final:** a notice appears on the final. Click **Create run-off**, race and score it. Run-offs repeat until no tie is left.
- **Tie in Best of the Rest:** on **Publish Results**, click **Choose as winner**.
- **Tie in People's Choice:** on **Voting Results**, use **Override winner**.

## Finish line

Check the video. If it is still unclear, rerun the cars in question. There is no timer connected to the app.

## A heat was scored wrong

Edit it on the heat's page. If a later round was already created from it, editing won't change who is in that round. Ask the admin before deleting anything: deleting a race also deletes its results.

## Lost connection or app down

1. Keep racing on paper with the backup scorer.
2. The admin checks the server and network.
3. Enter the missing heats before creating the next stage.

## Restore from a backup

Restore only works into an **empty** database. **This replaces the event's data, so it is the admin's job and a last resort.**

1. If the app still works, **Download backup** first. Keep it separate from the one you're restoring.
2. In `server/`, check that `server/.env` points at the database you mean to erase, then run `npx ts-node scripts/clear-db.ts`. It erases racers, cars, races, results and votes without asking.
3. In the app: **Backup** → choose the file → type `RESTORE` → **Restore backup**.
4. Check the racer, car and race counts, then re-enter any heats scored since the backup, from the paper sheets.

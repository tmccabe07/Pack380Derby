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
3. **Close check-in.** Then **Races** → **+ Create Race**: Preliminary, one division at a time (cub, sibling, adult), **Lane rotation**, 3 rounds (see Preliminary options below).
4. On each round's race page, **Print Heat Sheets** for the [backup scorer](backup-scorer.md).
5. Race and score ([scorer](scorer.md)).
6. Create the **semifinal**, race it, then the **final**, for each division. Print sheets each time. The [scorer](scorer.md) publishes each semifinal.
7. Close voting and set the People's Choice winners ([Voting](voting.md) is the families' page; see Voting below). Settle any ties. The scorer then prints the announcer sheet.
8. After the awards, the scorer publishes the finals. You publish **Best of the Rest** on **Publish Results** and **People's Choice** on **Voting Results**.
9. **Backup** → **Download backup**. Keep it private: it has real names.

Download a backup after each stage as well.

## Preliminary options

**Create Race** offers two kinds of **Lane assignment**:

| | Lane rotation (use this) | Random |
|---|---|---|
| What you get | All rounds at once (3 by default) | One shuffled round |
| Lanes | A car doesn't repeat a lane, as long as there are no more rounds than usable lanes | By chance, so a car may get the same lane again |
| Use it when | For the real event: it is fairer across lanes | You want a single quick round |

With rotation, each round appears as its own race. To start over, delete that division's preliminary races first; only do this before any heat is scored.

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
- **Tie in People's Choice:** see Voting below.

## Voting

Families vote from their phones with the participant password; point them to [How to vote](voting.md). One phone can be shared.

1. **Before the event:** add the categories on the **Competition** page. Check that every adult who should vote is registered as a racer.
2. **Cutoff:** announce when voting ends. **The app does not close voting**, so votes made later still count.
3. **At the cutoff:** open **Voting Results** (reload to update). For each category, choose the winning car under **Override winner** and click **Set winner**, even if there is no tie. This locks it, so late votes can't change what was announced.
4. **After the awards:** click **Publish winner to Results** for each category.

A **Tie for first** label means you decide the winner before step 3.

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
2. Before erasing anything, the admin saves the photos with `scripts/export-photos.ts`. Erasing the database also deletes the stored photos.
3. In `server/`, check that `server/.env` points at the database you mean to erase, then run `npx ts-node scripts/clear-db.ts`. It erases racers, cars, races, results, votes and vote categories without asking. For the hosted site, `server/.env` is not enough: follow "Clear test data" in `server/PRODUCTION.md`.
4. In the app: **Backup** → choose the file → type `RESTORE` → **Restore backup**.
5. Car photos aren't in the backup. If they're missing, the admin restores them with `scripts/import-photos.ts` (see "Photos" in `server/PRODUCTION.md`).
6. Check the racer, car and race counts, then re-enter any heats scored since the backup, from the paper sheets.

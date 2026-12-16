# 18. Every registered racer can vote

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #163

## Context

The voting page only opened for Cub Scout racers. Issue #163 asked who should be able to vote: Cub Scouts only, every registered racer, or anyone at the derby.

## Decision

Pack 380 leadership decided that **any Cub or racer can vote**. That means every registered racer, including siblings and adults who raced. Parents and guests who didn't race can't vote, so voters stay in the racer table and no check-in step is added. The honor system from 0010 still applies.

`voterId` is now required on `POST /api/voting`. Before, leaving it out made the server replace the first vote it found in that category, which was probably someone else's.

## Consequences

- The voting page opens for every racer type and has the racer picker at the top, so voters see who they are voting as and can change it. With no racer chosen it asks the user to choose one.
- One vote per voter per category still holds, so a family with several racers gets several votes.
- The server doesn't check who the voter is, as accepted in 0010.

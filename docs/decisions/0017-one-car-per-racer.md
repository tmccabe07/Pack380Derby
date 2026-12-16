# 17. Each racer registers one car

- **Status:** Accepted
- **Date:** 2026-12-16
- **Issue / PR:** #152

## Context

Issue #152 adds an "Add car" action to the Cars screen. The question came up whether an organizer should be able to add a second car to a racer who already has one. The database already limits a racer to one car (`Car.racerId` is `@unique` in `schema.prisma`), but no record explained that this is intended.

## Decision

- **One car per racer.** A racer enters the derby with a single car. The `@unique` on `Car.racerId` stays.
- **Registering again updates the car.** Registering a scout who already has a car this year updates that car instead of adding another.
- **No "add a second car" action.** "Add car" on `/cars` opens the registration form, which registers a racer together with a car. To change a racer's car, edit it.
- **Siblings and adults** are separate racers, each with their own car (see 0005).

## Consequences

- Features can treat a racer and their car as one entry. Results, voting and heats don't need to pick between a racer's cars.
- A family that wants to race two cars needs two racers.
- Allowing several cars per racer later would need a migration to drop the unique constraint, plus changes to registration and results. That would need a new record that supersedes this one.

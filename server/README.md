# Pinewood Derby Web Service

Built with NestJS

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov

# API smoke test
$ npm run smoke
```

### API smoke test

`npm run smoke` checks the main API flows end to end with synthetic data: auth, racer and car CSV import, race progression from prelims to the final (including a tie at the cutoff), heat lanes, results filters, and not-found handling.

It needs PostgreSQL running and `dev.env` set up. It creates a throwaway `derby_smoke` database on the same PostgreSQL server, applies migrations, builds the server, and starts it on port 3005 (set `SMOKE_PORT` to change it). When the checks finish, or fail, it stops the server and drops the database. It never connects to the database named in `dev.env`.

The checks are in `scripts/smoke/checks.mjs`. Expected values describe current behavior; if you change behavior on purpose, update the matching check in the same PR.

## API Testing

### Competition Management

Lanes and race multipliers are read and changed through one endpoint (see `docs/decisions/0002-persist-competition-config.md`).

##### Get competition configuration
GET /api/competition/config
Returns: { numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1 }

##### Update competition configuration
Partial update: omitted fields keep their current values. Returns the full updated configuration. Usable lanes must be between 1 and numLanes; multipliers must be whole numbers of 1 or more.
PUT /api/competition/config
{
    "numLanes": 4,
    "usableLanes": [1, 3, 4],
    "semifinalMultiplier": 2,
    "finalMultiplier": 1
}

##### Get the current heat
GET /api/competition/current-heat

The heat on the track now, for displays to follow (see `docs/decisions/0014-current-heat-pointer.md`). Readable with either password. `current` is null until a heat has been set, or if its race was deleted.
Returns: { "current": { "raceId": 4, "heatId": 1, "raceName": "...", "raceType": 10, "racerType": "cub", "lanes": [{ "lane": 1, "carId": 11, "carName": "...", "racerName": "...", "result": null }] } }

##### Set the current heat
PUT /api/competition/current-heat
{ "raceId": 4, "heatId": 1 }

Organizer only. The app calls this when the scorer uses "Save and next heat". Returns 404 if the heat doesn't exist. `heatId` is 0-based (the app shows heat 1).

### Racer Management

#### Get all racers
GET /api/racer

#### Get racer by ID
GET /api/racer/:id

#### Create new racer
POST /api/racer
```json
{
    "name": "Jane Doe",
    "den": "Den 8",
    "rank": "tiger",
    "racerType": "cub"
}
```

**Fields:**
- `name` (required): The name of the racer
- `den` (optional): Den number or identifier
- `rank` (required): Valid values are: lion, tiger, wolf, bear, webelos, aol, sibling, adult
- `racerType` (optional): Valid values are: cub, sibling, adult. Defaults to 'cub' if not provided

#### Update racer
PATCH /api/racer/:id
```json
{
    "name": "John Doe",
    "den": "Den 7",
    "rank": "webelos",
    "racerType": "cub"
}
```

#### Delete racer
DELETE /api/racer/:id

### Car Management

#### Get all cars
GET /api/car

**Query Parameters:**
- `racerId` (optional): Filter cars by racer ID
- `include` (optional): When set to `racer`, includes the racer object in the response

**Examples:**
- `GET /api/car` - Returns all cars without racer objects
- `GET /api/car?include=racer` - Returns all cars with racer objects included
- `GET /api/car?racerId=25` - Returns cars filtered by racer ID

#### Get car by ID
GET /api/car/:id

#### Create new car
POST /api/car
```json
{
    "name": "Speed Demon",
    "weight": 5.0,
    "racerId": 25,
    "year": 2025,
    "image": "somebase64encodedstringhere"
}
```

**Fields:**
- `name` (required): The name of the car
- `weight` (required): The official weight of the car in ounces, as a number (e.g., 4.98). It must be above 0 and at most 5.00, with no more than 3 decimal places. The same limit applies to CSV import.
- `racerId` (required): The ID of the racer who owns this car
- `year` (optional): The 4 digit year that this car raced
- `image` (optional): Base64 encoded string of the car image

#### Update car
PATCH /api/car/:id
```json
{
    "name": "Lightning Bolt",
    "weight": 4.9,
    "racerId": 25,
    "year": 2025,
    "image": "updatedbase64string"
}
```

#### Delete car
DELETE /api/car/:id

#### Get cars by racer ID
GET /api/car/racer/:racerId

#### Get race history for a car
GET /api/car/:id/races
Returns race history for a specific car including race ID, heat ID, lane, result, and race name.

### Race Management

#### To create races

POST /api/race 
{
    "raceType": 10,
    "racerType": "cub"
}

This will create a preliminary race with a unique race id and as many heats as necessary to race all of the cars associated with cub racerType with the number of lanes specified per heat based on the competition configuration. The raceType parameter now specifies which stage you want to CREATE (not the current stage).

numLanes: number of lanes that are active in a race.  Max is 6.

Note: The numLanes parameter is no longer required as it uses the usable lanes configured via the competition API.

raceType mapping:
10 = preliminary - creates preliminary races from all cars
20 = semifinal - creates semifinal races based on preliminary results (or prelim-deadheat if ties need resolution)
30 = final - creates final races based on semifinal results (or semi-deadheat if ties need resolution)

Note: Deadheat races (40=prelim-deadheat, 50=semi-deadheat) are automatically created when needed to resolve ties. After completing deadheat races, call the same endpoint again with the same raceType to create the intended stage. Once a division has a final, calling again with raceType 30 creates a final run-off (60) for every group of cars still tied for a place in the final; it returns 400 if there are no ties left (see decision 0012).

Example workflow:
1. POST /api/race with raceType=10 to create preliminary races
2. Complete preliminary races and record results
3. POST /api/race with raceType=20 to create semifinals (may create prelim-deadheat if there are ties)
4. If deadheat was created, complete it and call POST /api/race with raceType=20 again to create semifinals
5. Complete semifinal races and record results
6. POST /api/race with raceType=30 to create finals (may create semi-deadheat if there are ties)
7. If deadheat was created, complete it and call POST /api/race with raceType=30 again to create finals

racerType: 
cub = all cub ranks, inclusive of lion, tiger, wolf, bear, webelos, aol
sibling = all siblings
adult = all adults

All heats are stored in table "public"."HeatLane".  Race metadata is stored in "public"."Race".

#### Get all races
GET /api/race

Retrieves race metadata

#### Get race by ID
GET /api/race/:id

Retrieves race metadata

#### Delete race
DELETE /api/race/:id

#### Clear all races
DELETE /api/race/deleteall/clear

Note, clearing heatlanes needs to be done separately.

#### Import races from CSV
POST /api/race/import
Upload CSV file with header: racename,numlanes,racetype,rank

#### Get all heats for a race
GET /api/race/:id/heats
Returns all heat lanes for a specific race including car and racer information.

#### Get heat lanes for specific heat and race
GET /api/race/:raceId/heat/:heatId
Returns heat lanes for a specific heat within a race.

#### Get races by race type (round)
GET /api/race/round/:raceType
Returns all races for a specific race type (e.g., all preliminaries, semifinals, etc.).

#### Get races by race type and rank (round)
GET /api/race/round/:raceType/:rank
Returns all races for a specific race type and rank combination (e.g., all cub preliminaries).

### Heat Lane Management

#### Get all heat lanes
GET /api/heat-lane

#### Get heat lane by ID
GET /api/heat-lane/:id

#### Save a heat's results
PUT /api/race/:raceId/heat/:heatId/results
```json
{ "results": [{ "laneId": 17, "result": 2 }, { "laneId": 18, "result": 1 }] }
```

This is the key API to use to update scores. It saves the places for every car in the heat together: all lanes are saved, or none are. It returns 400 if a car is missing a place, two cars share a place, or a place is outside 1 to the number of cars in the heat. Organizer only.

#### Next heat to score
GET /api/race/:raceId/heat/:heatId/next

Returns `{ "next": { "raceId": 4, "heatId": 1 } }`: the next unscored heat in the same stage and division, or an earlier one that was skipped. `next` is null when every other heat there is scored.

#### Races created from a race's results
GET /api/race/:id/later-races

The next stage, dead heat or run-off in the same division created after this race. The app warns when editing a heat that later races were built from.

#### Update heat lane result
POST /api/heat-lane/:id/:result
e.g. POST /api/heat-lane/1/2

This will update the heat-lane row id of 1 with the result of 2 (where lower numbers are better positions). It updates a single lane without checking the rest of the heat; the app uses the heat route above instead.

#### Get heat lanes by race ID
GET /api/heat-lane/race/:raceId

#### Get heat lanes by heat ID
GET /api/heat-lane/heat/:heatId

### Voting Management

#### Get all votes
GET /api/voting

#### Get vote by ID
GET /api/voting/:id

#### Create new vote
POST /api/voting
{
    "carId": 1,
    "category": "Most Creative",
    "voterIdentifier": "user123"
}

#### Update vote
PUT /api/voting/:id
{
    "carId": 2,
    "category": "Best Paint Job",
    "voterIdentifier": "user123"
}

#### Delete vote
DELETE /api/voting/:id

#### Get votes by car ID
GET /api/voting/car/:carId

#### Get votes by category
GET /api/voting/category/:category

#### Get voting results summary
GET /api/voting/results

### Registration

Create racer, then create a car linked to that person

POST /api/racer
```json
{
    "name": "Jane Doe",
    "den": "Den 8",
    "rank": "tiger",
    "racerType": "cub"
}
```

POST /api/car
```json
{
    "name": "Speed Racer",
    "weight": "5.0",
    "racerId": 25,
    "year": 2025,
    "image": "somebase64encodedstringhere"
}
```

**Note:** `racerId` is the unique id of the racer that was created in the first POST request. 



### Results Management

#### Update results
POST /api/heat-lane/:id/:result
e.g. POST /api/heat-lane/1/2

This will update the heat-lane row id of 1 with the result of 2 

#### Get weighted total results with flexible filtering
GET /api/results?include={filters}&exclude={raceTypes}

Returns weighted total results for all cars based on the specified filters. The weighted total is calculated as: sum of (result × 100) for each heat. Lower weighted totals indicate better performance.

**Query Parameters:**
- `include` (required): Comma-separated filter values
  - racerType: `cub`, `sibling`, `adult`
  - raceType: `10`, `20`, `30`, `40`, `50`
  - rank: `lion`, `tiger`, `wolf`, `bear`, `webelos`, `aol`
  - Combinations: Use commas to combine multiple filters (e.g., `cub,10` for racerType=cub AND raceType=10)
- `exclude` (optional): Comma-separated raceType values to exclude (e.g., `30` or `10,20`)

**Examples:**

Single filter by racerType:
- `GET /api/results?include=cub` - All results for racerType=cub
- `GET /api/results?include=sibling` - All results for racerType=sibling
- `GET /api/results?include=adult` - All results for racerType=adult

Single filter by raceType:
- `GET /api/results?include=10` - All results for raceType=10 (preliminary)
- `GET /api/results?include=20` - All results for raceType=20 (semifinal)
- `GET /api/results?include=30` - All results for raceType=30 (final)

Single filter by rank:
- `GET /api/results?include=lion` - All results for rank=lion
- `GET /api/results?include=tiger` - All results for rank=tiger
- `GET /api/results?include=bear` - All results for rank=bear

Combined filters (racerType + raceType):
- `GET /api/results?include=cub,10` - Results for racerType=cub AND raceType=10
- `GET /api/results?include=sibling,20` - Results for racerType=sibling AND raceType=20

Combined filters (rank + raceType):
- `GET /api/results?include=lion,10` - Results for rank=lion AND raceType=10
- `GET /api/results?include=webelos,30` - Results for rank=webelos AND raceType=30

With exclusions:
- `GET /api/results?include=cub&exclude=30` - All cub results excluding finals (raceType=30)
- `GET /api/results?include=lion&exclude=10,20` - Lion rank results excluding raceTypes 10 and 20
- `GET /api/results?include=sibling&exclude=40,50` - Sibling results excluding deadheat races

**Response Format:**
```json
[
  {
    "carId": 1,
    "rank": "lion",
    "racerType": "cub",
    "raceType": 10,
    "weightedTotal": 306
  }
]
```

**Notes:**
- Empty lanes have no heat lane row, so they never appear in results
- Results are sorted by weightedTotal (ascending - lower is better)
- When filtering by racerType only or rank only, raceType in the response will be null (aggregating across all race types)
- raceType mapping: 10=preliminary, 20=semifinal, 30=final, 40=preliminarydeadheat, 50=semideadheat, 60=final run-off. With raceType 30, results come back in run-off order with a `place` for each car; cars still tied share a place

#### Get best-of-the-rest by rank (excluding finalists)
GET /api/results/best-of-the-rest/:rank

Returns the top result(s) for the specified rank across all race types, excluding any cars that made it to the finals race (raceType 30). If multiple cars are tied for the best score, all tied cars are returned.

**Parameters:**
- `rank`: lion, tiger, wolf, bear, webelos, aol, cub, sibling, adult

**Example:**
- `GET /api/results/best-of-the-rest/lion` - Returns the best performing lion rank car(s) that did not make it to finals

This endpoint is useful for determining "best of the rest" or consolation awards for cars that performed well but didn't advance to finals. The score aggregates weighted results (result × 100) across all preliminary, semifinal, and deadheat races.

**Note:** This endpoint uses the rank stored in the Racer table (via car.racer.rank), not the racerType field in HeatLane.

## Competition Configuration Notes

- **Total Lanes**: Defines the physical number of lanes on the track (1-6)
- **Usable Lanes**: Array of lane numbers that are actually usable for racing
- **Semifinal Multiplier**: Determines how many cars advance from quarterfinals to semifinals (multiplier × lanes per heat)
- **Final Multiplier**: Determines how many cars advance from semifinals to finals (multiplier × lanes per heat)

The race generation system automatically uses the configured usable lanes and multipliers, so races will only use the lanes specified in the usable lanes configuration and advancement will follow the configured multipliers.



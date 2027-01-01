// API smoke checks. They create synthetic data through the public API, so only
// run them against a throwaway database: use `npm run smoke` (run.mjs), which
// sets one up and removes it afterwards.
//
// Expected values describe current behavior on main. If you change behavior on
// purpose, update the expectation here in the same PR.
import { isDeepStrictEqual } from 'node:util';

// tokens: { participant, organizer }. Setup and race flows use the organizer
// token; the auth checks below cover what participants can and cannot do.
// db: { sql(statement), script(name, ...args) } act on the smoke database
// directly (see run.mjs); script returns a promise of whether it succeeded.
export async function runChecks(base, tokens, { sql, script }) {
  const results = [];
  const check = (name, actual, expected) => {
    const pass = isDeepStrictEqual(actual, expected);
    results.push({ name, pass, actual, expected });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
    if (!pass) {
      console.log(`      expected: ${JSON.stringify(expected)}`);
      console.log(`      actual:   ${JSON.stringify(actual)}`);
    }
  };

  const auth = { Authorization: `Bearer ${tokens.organizer}` };
  const participant = { Authorization: `Bearer ${tokens.participant}` };
  async function call(method, path, body, headers = auth) {
    const init = { method, headers: { ...headers } };
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(base + path, init);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json };
  }
  const csv = (name, content) => {
    const fd = new FormData();
    fd.append('file', new Blob([content], { type: 'text/csv' }), name);
    return fd;
  };
  const range = (from, to) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);

  // --- Auth guard
  check(
    'auth: no token is rejected',
    (await call('GET', '/api/racer', undefined, {})).status,
    401,
  );
  check(
    'auth: wrong token is rejected',
    (
      await call('GET', '/api/racer', undefined, {
        Authorization: 'Bearer wrong',
      })
    ).status,
    401,
  );
  check(
    'auth: non-Bearer scheme is rejected',
    (
      await call('GET', '/api/racer', undefined, {
        Authorization: `Basic ${tokens.organizer}`,
      })
    ).status,
    401,
  );
  check(
    'auth: valid token is accepted',
    (await call('GET', '/api/racer')).status,
    200,
  );
  check(
    'auth: roles are reported',
    [
      (await call('GET', '/api/auth/me')).json?.role,
      (await call('GET', '/api/auth/me', undefined, participant)).json?.role,
    ],
    ['organizer', 'participant'],
  );
  check(
    'auth: participant can read',
    (await call('GET', '/api/racer', undefined, participant)).status,
    200,
  );
  check(
    'auth: participant cannot create a racer',
    (
      await call(
        'POST',
        '/api/racer',
        { name: 'Smoke Intruder', den: '1', rank: 'lion', racerType: 'cub' },
        participant,
      )
    ).status,
    403,
  );
  check(
    'auth: participant cannot change competition config',
    (
      await call(
        'PUT',
        '/api/competition/config',
        { numLanes: 4, usableLanes: [1, 2, 3, 4] },
        participant,
      )
    ).status,
    403,
  );
  check(
    'auth: participant cannot read vote totals',
    (await call('GET', '/api/voting', undefined, participant)).status,
    403,
  );

  // --- Data version (#89): screens reload only when this changes.
  const dataVersion = async () =>
    (await call('GET', '/api/data-version', undefined, participant)).json
      ?.version;
  const versionBefore = await dataVersion();
  check(
    'data version: reads leave it alone',
    [typeof versionBefore, await dataVersion()],
    ['string', versionBefore],
  );
  await call('PUT', '/api/competition/config', { numLanes: 4 });
  check(
    'data version: a write changes it',
    (await dataVersion()) !== versionBefore,
    true,
  );

  // --- Competition config: 4 lanes, so 8 cars reach the semifinal and 4 the final
  const config = await call('PUT', '/api/competition/config', {
    numLanes: 4,
    usableLanes: [1, 2, 3, 4],
  });
  check(
    'config: set 4 lanes',
    [config.status, config.json?.numLanes, config.json?.usableLanes],
    [200, 4, [1, 2, 3, 4]],
  );

  // --- Racer CSV import: 10 cubs, 9 siblings with rank N/A, an adult with a
  // blank rank, and two bad rows (an unknown rank, and a cub without one).
  const ranks = ['lion', 'tiger', 'wolf', 'bear', 'webelos'];
  let racerCsv = 'name,den,rank,racertype\n';
  for (let i = 1; i <= 10; i++)
    racerCsv += `Smoke Cub ${i},${i},${ranks[i % 5]},cub\n`;
  for (let i = 1; i <= 9; i++)
    racerCsv += `Smoke Sib ${i},sibling,N/A,sibling\n`;
  racerCsv += 'Smoke Adult,adult,,adult\n';
  racerCsv += 'Smoke Bad,1,tigger,cub\n';
  racerCsv += 'Smoke No Rank,1,N/A,cub\n';
  const racerImport = await call(
    'POST',
    '/api/racer/import',
    csv('racers.csv', racerCsv),
  );
  check(
    'racer import: good rows imported, bad rows reported',
    [racerImport.status, racerImport.json?.success, racerImport.json?.failed],
    [201, 20, 2],
  );
  check(
    'racer import: errors name the bad ranks',
    [
      /Smoke Bad.*Invalid rank: tigger/.test(
        racerImport.json?.errors?.[0] ?? '',
      ),
      /Smoke No Rank.*Invalid rank: N\/A/.test(
        racerImport.json?.errors?.[1] ?? '',
      ),
    ],
    [true, true],
  );
  const badHeader = await call(
    'POST',
    '/api/racer/import',
    csv('bad.csv', 'nope\nx\n'),
  );
  check(
    'racer import: bad header is rejected',
    [
      badHeader.status,
      /Invalid CSV header/.test(badHeader.json?.message ?? ''),
    ],
    [400, true],
  );

  // --- Configured dens (#206). Smoke Cub 1 is a tiger. Nothing here adds a
  // racer, and the list is cleared afterwards so later checks aren't affected.
  const setDens = (dens) => call('PUT', '/api/competition/config', { dens });
  const savedDens = await setDens([{ number: 1, rank: 'tiger' }]);
  check(
    'dens: saved',
    [savedDens.status, savedDens.json?.dens],
    [200, [{ number: 1, rank: 'tiger' }]],
  );
  check(
    'dens: a den cannot have two ranks',
    (
      await setDens([
        { number: 1, rank: 'tiger' },
        { number: 1, rank: 'bear' },
      ])
    ).status,
    400,
  );
  const cubOne = (await call('GET', '/api/racer')).json.find(
    (r) => r.name === 'Smoke Cub 1',
  );
  const moveCub = (changes) =>
    call('PATCH', `/api/racer/${cubOne.id}`, changes);
  check(
    'dens: stored as the den number',
    (await moveCub({ den: 'Den 1' })).json?.den,
    '1',
  );
  check(
    'dens: a rank that contradicts the den is rejected',
    (await moveCub({ rank: 'bear' })).status,
    400,
  );
  const wrongDen = await call(
    'POST',
    '/api/racer/import',
    csv('dens.csv', 'name,den,rank,racertype\nSmoke Lost,9,,cub\n'),
  );
  check(
    'dens: import reports an unknown den',
    [wrongDen.json?.success, /isn't set up/.test(wrongDen.json?.errors?.[0])],
    [0, true],
  );
  await setDens([]);

  // --- Multi-pack events (#103). Turned off again afterwards, and the one
  // racer added here is removed.
  const setMultiPack = (multiPack) =>
    call('PUT', '/api/competition/config', { multiPack });
  check(
    'multi-pack: turned on',
    (await setMultiPack(true)).json?.multiPack,
    true,
  );
  const visitor = { name: 'Smoke Visitor', rank: 'bear', racerType: 'cub' };
  check(
    'multi-pack: a cub needs a pack',
    (await call('POST', '/api/racer', visitor)).status,
    400,
  );
  const visiting = await call('POST', '/api/racer', {
    ...visitor,
    pack: 'Pack 12',
  });
  check(
    'multi-pack: no den needed, pack stored as its number',
    [visiting.status, visiting.json?.pack],
    [201, '12'],
  );
  await call('DELETE', `/api/racer/${visiting.json?.id}`);
  check(
    'multi-pack: den standings are left out',
    (await call('GET', '/api/results/dens')).json?.dens,
    [],
  );
  await setMultiPack(false);

  const racers = (await call('GET', '/api/racer')).json.filter((r) =>
    r.name.startsWith('Smoke'),
  );
  const racerId = Object.fromEntries(racers.map((r) => [r.name, r.id]));
  // Siblings and adults with N/A or a blank rank get their racer type as rank,
  // matching racers created in the app.
  const rankOf = (name) => racers.find((r) => r.name === name)?.rank;
  check(
    'racer import: ranks stored as expected',
    [rankOf('Smoke Cub 1'), rankOf('Smoke Sib 1'), rankOf('Smoke Adult')],
    ['tiger', 'sibling', 'adult'],
  );

  // --- Car CSV import: one car per racer, plus one for a racer that doesn't exist
  let carCsv = 'name,weight,racerid,year,image\n';
  for (let i = 1; i <= 10; i++)
    carCsv += `Cub Car ${i},5.0,${racerId[`Smoke Cub ${i}`]},2026,cub${i}.jpg\n`;
  for (let i = 1; i <= 9; i++)
    carCsv += `Sib Car ${i},5.0,${racerId[`Smoke Sib ${i}`]},2026,sib${i}.jpg\n`;
  carCsv += 'Orphan Car,5.0,99999,2026,x.jpg\n';
  carCsv += `Heavy Car,5.01,${racerId['Smoke Cub 11']},2026,x.jpg\n`;
  const carImport = await call(
    'POST',
    '/api/car/import',
    csv('cars.csv', carCsv),
  );
  check(
    'car import: good rows imported, bad row reported',
    [carImport.status, carImport.json?.success, carImport.json?.failed],
    [201, 19, 2],
  );
  check(
    'car import: a car over 5.00 oz is rejected',
    carImport.json?.errors?.some((e) => e.includes('Invalid weight: "5.01"')),
    true,
  );
  const carError = carImport.json?.errors?.[0] ?? '';
  check(
    'car import: error names the row and includes a message',
    carError.startsWith('Failed to import car from line: Orphan Car') &&
      !/Error: (undefined)?$/.test(carError),
    true,
  );

  // --- Car numbers (#93): a deleted car's number is reused by the next one
  const numbered = (await call('GET', '/api/car')).json;
  check(
    'car number: imported cars are numbered 1..n with no gaps',
    numbered.map((c) => c.carNumber).sort((a, b) => a - b),
    range(1, numbered.length),
  );
  const victim = numbered[3];
  await call('DELETE', `/api/car/${victim.id}`);
  const reregistered = await call('POST', '/api/car', {
    name: victim.name,
    weight: victim.weight,
    racerId: victim.racerId,
  });
  check(
    'car number: delete then re-register reuses the freed number',
    [reregistered.status, reregistered.json?.carNumber],
    [201, victim.carNumber],
  );
  check(
    'car number: the new car still gets a new id',
    reregistered.json?.id > victim.id,
    true,
  );
  const newId = reregistered.json?.id;
  const other = numbered.find((c) => c.carNumber !== victim.carNumber);
  check(
    'car number: an organizer cannot give two cars one number',
    (await call('PATCH', `/api/car/${newId}`, { carNumber: other.carNumber }))
      .status,
    409,
  );
  check(
    'car number: the conflict message names the lowest free number',
    /lowest free number is \d+\./.test(
      (await call('PATCH', `/api/car/${newId}`, { carNumber: other.carNumber }))
        .json?.message,
    ),
    true,
  );
  check(
    'car number: an organizer can change it to a free number',
    (await call('PATCH', `/api/car/${newId}`, { carNumber: 500 })).json
      ?.carNumber,
    500,
  );
  check(
    'car number: a participant cannot change it',
    (
      await call(
        'PATCH',
        `/api/car/${newId}`,
        { carNumber: victim.carNumber },
        participant,
      )
    ).status,
    403,
  );
  // A detailed car photo is well over Express's 100 KB default request limit.
  const photo = `data:image/jpeg;base64,${'A'.repeat(500 * 1024)}`;
  const withPhoto = await call('PATCH', `/api/car/${newId}`, { image: photo });
  const photoUrl = withPhoto.json?.photoUrl ?? '';
  const fetchPhoto = async (url) => {
    // No password: this is what an <img> tag does.
    const res = await fetch(base + url);
    return [
      res.status,
      res.headers.get('content-type'),
      (await res.arrayBuffer()).byteLength,
    ];
  };
  const photoBytes = Buffer.from(photo.split(',')[1], 'base64').length;
  check(
    'car photo: a large photo is saved and its signed link serves it',
    [withPhoto.status, ...(await fetchPhoto(photoUrl))],
    [200, 200, 'image/jpeg', photoBytes],
  );
  check(
    'car photo: a changed signature is refused',
    (await fetchPhoto(`${photoUrl}x`))[0],
    404,
  );
  await call('PATCH', `/api/car/${newId}`, { name: 'Renamed' });
  const lists = await Promise.all(
    [
      '/api/car',
      '/api/car?include=racer',
      '/api/car/byRacerType/cub',
      '/api/car/byRacerType/sibling',
      '/api/heat-lane',
      '/api/voting',
    ].map((path) => call('GET', path)),
  );
  check(
    'car photo: lists carry links, never the photo',
    lists.map((r) => [r.status, JSON.stringify(r.json).includes('AAAAAAAA')]),
    lists.map(() => [200, false]),
  );
  check(
    'car photo: saving other fields keeps the photo',
    (await fetchPhoto(photoUrl))[0],
    200,
  );
  const backup = await call('GET', '/api/admin/backup');
  check(
    'car photo: the backup still holds the photo',
    backup.json?.tables?.car?.find((c) => c.id === newId)?.image?.length,
    photo.length,
  );
  const cleared = await call('PATCH', `/api/car/${newId}`, {
    image: '',
    name: victim.name,
  });
  check(
    'car photo: removing it ends the link',
    [cleared.json?.photoUrl, (await fetchPhoto(photoUrl))[0]],
    [null, 404],
  );

  // Put it back so later checks see the numbers they expect.
  await call('PATCH', `/api/car/${newId}`, { carNumber: victim.carNumber });

  const cars = (await call('GET', '/api/car')).json.filter((c) =>
    /^(Cub|Sib) Car/.test(c.name),
  );
  const carName = Object.fromEntries(cars.map((c) => [c.id, c.name]));
  const carNum = (id) => Number(carName[id].split(' ').pop());

  // --- CRUD and not-found handling
  const someCar = cars[0];
  check(
    'car: get by id',
    (await call('GET', `/api/car/${someCar.id}`)).status,
    200,
  );
  check(
    'car: update weight',
    (await call('PATCH', `/api/car/${someCar.id}`, { weight: 4.89 })).json
      ?.weight,
    4.89,
  );
  check(
    'car: update over 5.00 oz is rejected',
    (await call('PATCH', `/api/car/${someCar.id}`, { weight: 5.001 })).status,
    400,
  );
  for (const p of ['racer', 'car', 'heat-lane', 'race']) {
    check(
      `not found: GET ${p} returns 404`,
      (await call('GET', `/api/${p}/99999`)).status,
      404,
    );
    // An empty body is valid for every update DTO, so a 404 can't be a 400
    // from validation in disguise.
    check(
      `not found: PATCH ${p} returns 404`,
      (await call('PATCH', `/api/${p}/99999`, {})).status,
      404,
    );
    check(
      `not found: DELETE ${p} returns 404`,
      (await call('DELETE', `/api/${p}/99999`)).status,
      404,
    );
  }
  // Votes have GET and DELETE by id but no PATCH.
  check(
    'not found: GET voting returns 404',
    (await call('GET', '/api/voting/99999')).status,
    404,
  );
  check(
    'not found: DELETE voting returns 404',
    (await call('DELETE', '/api/voting/99999')).status,
    404,
  );
  // --- People's Choice (#189): tie, override, publish, public winners.
  {
    const cars = (await call('GET', '/api/car')).json;
    const racers = (await call('GET', '/api/racer')).json;
    const cat = (
      await call('POST', '/api/voting/category', { name: 'Smoke People Choice' })
    ).json;
    const [carA, carB] = cars;
    // One vote each from two voters: a tie for first.
    for (const [voter, car] of [
      [racers[0], carA],
      [racers[1], carB],
    ]) {
      await call('POST', '/api/voting', {
        voterId: voter.id,
        carId: car.id,
        categoryId: cat.id,
        score: 1,
      });
    }
    const resultFor = async () =>
      (await call('GET', '/api/voting/results')).json.find(
        (r) => r.categoryId === cat.id,
      );
    const tied = await resultFor();
    check(
      "people's choice: a tie has no winner",
      [tied.tie, tied.winnerCarId],
      [true, null],
    );
    check(
      "people's choice: a tie cannot be published",
      (await call('PUT', `/api/voting/category/${cat.id}/published`, { published: true })).status,
      400,
    );
    check(
      "people's choice: participants cannot see the results or change anything",
      [
        (await call('GET', '/api/voting/results', undefined, participant)).status,
        (
          await call('PUT', `/api/voting/category/${cat.id}/winner`, { carId: carA.id }, participant)
        ).status,
        (
          await call('PUT', `/api/voting/category/${cat.id}/published`, { published: true }, participant)
        ).status,
      ],
      [403, 403, 403],
    );
    await call('PUT', `/api/voting/category/${cat.id}/winner`, {
      carId: carB.id,
      note: 'Tie broken by the committee',
    });
    check(
      "people's choice: the override is the winner",
      (await resultFor()).winnerCarId,
      carB.id,
    );
    check(
      "people's choice: nothing is public before publishing",
      (await call('GET', '/api/voting/winners', undefined, participant)).json.some(
        (w) => w.categoryId === cat.id,
      ),
      false,
    );
    check(
      "people's choice: participants do not see the override in the category list",
      (await call('GET', '/api/voting/category', undefined, participant)).json.find(
        (c) => c.id === cat.id,
      ),
      { id: cat.id, name: 'Smoke People Choice', description: null },
    );
    check(
      "people's choice: publishing works once there is a winner",
      (await call('PUT', `/api/voting/category/${cat.id}/published`, { published: true })).status,
      200,
    );
    const published = (
      await call('GET', '/api/voting/winners', undefined, participant)
    ).json.find((w) => w.categoryId === cat.id);
    check(
      "people's choice: participants see only the winner, no counts",
      [published?.carId, 'totalScore' in (published ?? {})],
      [carB.id, false],
    );
    await call('DELETE', `/api/voting/category/${cat.id}`);
  }

  check(
    'not found: non-numeric heat-lane id returns 400',
    (await call('GET', '/api/heat-lane/abc')).status,
    400,
  );
  check(
    'not found: PATCH heat-lane result returns 404',
    (await call('PATCH', '/api/heat-lane/99999/1')).status,
    404,
  );

  // --- Races
  // Lanes of a stage for a racer type. Empty lanes have no row (#86).
  async function lanes(raceType, racerType) {
    const all = (await call('GET', `/api/heat-lane/byType/${raceType}`)).json;
    return all.filter((l) => l.racerType === racerType);
  }
  const count = async (p) => (await call('GET', `/api/${p}`)).json?.length;
  // Cars per heat, largest first, and whether every heat puts each car on its
  // own usable lane (1-4 here). Empty lanes have no row (#86).
  async function heatShape(raceType, racerType) {
    const byHeat = {};
    for (const l of await lanes(raceType, racerType)) {
      (byHeat[`${l.raceId}:${l.heatId}`] ??= []).push(l.lane);
    }
    const heats = Object.values(byHeat);
    return {
      sizes: heats.map((h) => h.length).sort((a, b) => b - a),
      lanesOk: heats.every(
        (h) => new Set(h).size === h.length && h.every((n) => n >= 1 && n <= 4),
      ),
    };
  }
  const carsIn = async (raceType, racerType) =>
    [
      ...new Set(
        (await lanes(raceType, racerType)).map((l) => carNum(l.carId)),
      ),
    ].sort((a, b) => a - b);
  // Each lane's result is the car's number, so car 1 is best. tieAt gives
  // that car the same score as the car before it.
  async function score(raceType, racerType, tieAt) {
    for (const l of await lanes(raceType, racerType)) {
      let n = carNum(l.carId);
      if (tieAt && n === tieAt) n = tieAt - 1;
      await call('PATCH', `/api/heat-lane/${l.id}/${n}`);
    }
  }
  async function createStage(raceType, racerType) {
    const r = await call('POST', '/api/race', {
      raceName: `smoke ${raceType}`,
      raceType,
      racerType,
    });
    return [r.status, r.json?.raceType];
  }
  // Creating a stage while earlier heats lack results is refused (#85).
  async function refusedUnscored(raceType, racerType) {
    const r = await call('POST', '/api/race', {
      raceName: `smoke ${raceType}`,
      raceType,
      racerType,
    });
    return [r.status, /not fully scored/.test(r.json?.message ?? '')];
  }

  // Cubs, no ties: 10 -> 8 -> 4
  const carsBefore = await count('car');
  const racersBefore = await count('racer');
  check('cub prelim: created', await createStage(10, 'cub'), [201, 10]);
  check('cub prelim: all 10 cars race', await carsIn(10, 'cub'), range(1, 10));
  // 10 cubs on 4 lanes: some heats full, some with an empty lane (#86).
  check(
    'cub prelim: heats of 4, 3, 3 with empty lanes left out',
    await heatShape(10, 'cub'),
    { sizes: [4, 3, 3], lanesOk: true },
  );
  check(
    'cub prelim: no placeholder racers or cars created',
    [await count('car'), await count('racer')],
    [carsBefore, racersBefore],
  );
  // Saving a whole heat at once (#88).
  {
    const prelimLanes = await lanes(10, 'cub');
    const { raceId, heatId } = prelimLanes[0];
    // In lane order, to match the heat endpoint.
    const heat = prelimLanes
      .filter((l) => l.raceId === raceId && l.heatId === heatId)
      .sort((a, b) => a.lane - b.lane);
    const url = `/api/race/${raceId}/heat/${heatId}/results`;
    const placesNow = async () =>
      (await call('GET', `/api/race/${raceId}/heat/${heatId}`)).json.map(
        (l) => l.result,
      );

    const dup = await call('PUT', url, {
      results: heat.map((l) => ({ laneId: l.id, result: 1 })),
    });
    check(
      'heat save: duplicate places refused, nothing saved',
      [dup.status, await placesNow()],
      [400, heat.map(() => null)],
    );
    check(
      'heat save: participant is refused',
      (
        await call(
          'PUT',
          url,
          { results: heat.map((l, i) => ({ laneId: l.id, result: i + 1 })) },
          participant,
        )
      ).status,
      403,
    );
    const ok = await call('PUT', url, {
      results: heat.map((l, i) => ({ laneId: l.id, result: heat.length - i })),
    });
    check(
      'heat save: every lane saved together',
      [ok.status, await placesNow()],
      [200, heat.map((_, i) => heat.length - i)],
    );
    const next = (await call('GET', `/api/race/${raceId}/heat/${heatId}/next`))
      .json?.next;
    check(
      'heat save: next heat is the following prelim heat',
      next && next.raceId === raceId && next.heatId !== heatId,
      true,
    );
    // Current-heat pointer for displays (#88).
    check(
      'current heat: participant can read it',
      (
        await call(
          'GET',
          '/api/competition/current-heat',
          undefined,
          participant,
        )
      ).status,
      200,
    );
    check(
      'current heat: participant cannot move it',
      (
        await call(
          'PUT',
          '/api/competition/current-heat',
          { raceId, heatId },
          participant,
        )
      ).status,
      403,
    );
    check(
      'current heat: refused for a heat that does not exist',
      (
        await call('PUT', '/api/competition/current-heat', {
          raceId,
          heatId: 99,
        })
      ).status,
      404,
    );
    await call('PUT', '/api/competition/current-heat', next);
    const current = (await call('GET', '/api/competition/current-heat')).json
      ?.current;
    check(
      'current heat: points at the heat it was moved to, with its cars',
      [current?.raceId, current?.heatId, current?.lanes?.length > 0],
      [next?.raceId, next?.heatId, true],
    );
    check(
      'heat save: no later races built from the prelim yet',
      (await call('GET', `/api/race/${raceId}/later-races`)).json,
      [],
    );
  }
  check(
    'cub semifinal: refused while prelim heats are unscored',
    await refusedUnscored(20, 'cub'),
    [400, true],
  );
  await score(10, 'cub');
  check('cub semifinal: created', await createStage(20, 'cub'), [201, 20]);
  check(
    'heat save: prelim warns that the semifinal was built from it',
    (
      await call(
        'GET',
        `/api/race/${(await lanes(10, 'cub'))[0].raceId}/later-races`,
      )
    ).json?.map((r) => r.raceType),
    [20],
  );
  check('cub semifinal: best 8 advance', await carsIn(20, 'cub'), range(1, 8));
  check('cub semifinal: every lane full (4, 4)', await heatShape(20, 'cub'), {
    sizes: [4, 4],
    lanesOk: true,
  });
  await score(20, 'cub');
  check('cub final: created', await createStage(30, 'cub'), [201, 30]);
  check('cub final: best 4 advance', await carsIn(30, 'cub'), range(1, 4));
  check('cub final: one full heat', await heatShape(30, 'cub'), {
    sizes: [4],
    lanesOk: true,
  });
  await score(30, 'cub');
  // Asking for the final again makes a run-off for final ties (#87); this
  // final has none, so it's refused and nothing is created.
  {
    const r = await call('POST', '/api/race', {
      raceName: 'smoke 30',
      raceType: 30,
      racerType: 'cub',
    });
    check(
      'cub final run-off: refused when the final has no ties',
      [r.status, /no run-off is needed/.test(r.json?.message ?? '')],
      [400, true],
    );
  }
  check('cub final run-off: none created', await carsIn(60, 'cub'), []);
  check(
    'cub final status: done, no ties',
    (await call('GET', '/api/race/final-status/cub')).json,
    { nextStep: 'done', ties: [], runoffHeats: [] },
  );
  check(
    'sibling final status: no final yet',
    (await call('GET', '/api/race/final-status/sibling')).json?.nextStep,
    'no-final',
  );
  check(
    'cub final: results give each car its place',
    (await call('GET', '/api/results?include=cub,30')).json?.map(
      (x) => x.place,
    ),
    [1, 2, 3, 4],
  );

  // --- Den and rank standings (#108). Cub car n is in den n and finishes
  // n-th in the pack, before and after the later rounds count.
  {
    const teams = async () =>
      (await call('GET', '/api/results/dens', undefined, participant)).json;
    const rankRows = (t) => t.ranks.map((r) => [r.name, r.score, r.racers]);
    const publish = async (published) => {
      for (const stage of [20, 30]) {
        await call('PUT', `/api/publication/cub/${stage}`, { published });
      }
    };
    const before = await teams();
    check(
      'den standings: every den listed, unpublished rounds not counted',
      [
        before.dens.map((d) => d.score),
        before.semifinalIncluded,
        before.finalIncluded,
      ],
      [range(1, 10), false, false],
    );
    check(
      'den standings: raced, registered and rank per den',
      [before.dens[0].racers, before.dens[0].registered, before.dens[0].rank],
      [1, 1, 'Tiger'],
    );
    check('den standings: ranks', rankRows(before), [
      ['Tiger', 3.5, 2],
      ['Wolf', 4.5, 2],
      ['Bear', 5.5, 2],
      ['Webelos', 6.5, 2],
      ['Lion', 7.5, 2],
    ]);
    await publish(true);
    const after = await teams();
    check(
      'den standings: published rounds are counted',
      [after.semifinalIncluded, after.finalIncluded, after.dens.length],
      [true, true, 10],
    );
    await publish(false);
  }

  // Siblings: cars 8 and 9 tie for the last semifinal spot
  check('sibling prelim: created', await createStage(10, 'sibling'), [201, 10]);
  check(
    'sibling prelim: all 9 cars race',
    await carsIn(10, 'sibling'),
    range(1, 9),
  );
  check(
    'sibling prelim: every heat has an empty lane (3, 3, 3)',
    await heatShape(10, 'sibling'),
    { sizes: [3, 3, 3], lanesOk: true },
  );
  await score(10, 'sibling', 9);
  check(
    'sibling semifinal with tie: creates a prelim dead heat instead',
    await createStage(20, 'sibling'),
    [201, 40],
  );
  check(
    'sibling dead heat: only the tied cars race',
    await carsIn(40, 'sibling'),
    [8, 9],
  );
  check(
    'sibling semifinal: refused while the dead heat is unscored',
    await refusedUnscored(20, 'sibling'),
    [400, true],
  );
  check('sibling semifinal: not created yet', await carsIn(20, 'sibling'), []);

  // --- Heat lane created directly, connected to a car and race
  const anyRace = (await call('GET', '/api/race')).json[0];
  const lane = {
    lane: 1,
    result: 0,
    heatId: 999,
    raceType: 10,
    racerType: 'cub',
    raceId: anyRace.id,
  };
  const hl = await call('POST', '/api/heat-lane', {
    ...lane,
    carId: someCar.id,
  });
  check(
    'heat lane: create with car and race',
    [hl.status, hl.json?.carId, hl.json?.raceId],
    [201, someCar.id, anyRace.id],
  );
  check(
    'heat lane: create without a car is rejected',
    (await call('POST', '/api/heat-lane', lane)).status,
    400,
  );
  check(
    'heat lane: delete',
    (await call('DELETE', `/api/heat-lane/${hl.json?.id}`)).status,
    200,
  );

  // --- Results filters. Totals weight each stage, so they're checked exactly.
  async function filterResults(query) {
    const r = await call('GET', `/api/results?include=${query}`);
    if (r.status !== 200) return { status: r.status, message: r.json?.message };
    const rows = Array.isArray(r.json) ? r.json : r.json?.results;
    const totals = rows.map((x) => x.totalScore ?? x.weightedTotal ?? x.total);
    // Map car -> total so tied cars can come back in either order.
    return {
      sorted: totals.every((t, i) => i === 0 || totals[i - 1] <= t),
      totals: Object.fromEntries(
        rows.map((x, i) => [carName[x.carId] ?? x.carId, totals[i]]),
      ),
    };
  }
  const named = (prefix, totals) => ({
    sorted: true,
    totals: Object.fromEntries(
      Object.entries(totals).map(([n, t]) => [`${prefix} ${n}`, t]),
    ),
  });
  const hundreds = (to) =>
    Object.fromEntries(range(1, to).map((n) => [n, n * 100]));

  check(
    'results: all cub races',
    await filterResults('cub'),
    named('Cub Car', {
      1: 300,
      2: 600,
      3: 900,
      9: 900,
      5: 1000,
      10: 1000,
      4: 1200,
      6: 1200,
      7: 1400,
      8: 1600,
    }),
  );
  check(
    'results: sibling prelims, including the tie',
    await filterResults('sibling'),
    named('Sib Car', { ...hundreds(7), 8: 800, 9: 800 }),
  );
  check(
    'results: cub prelim only',
    await filterResults('cub,10'),
    named('Cub Car', hundreds(10)),
  );
  check(
    'results: cub final only',
    await filterResults('cub,30'),
    named('Cub Car', hundreds(4)),
  );
  check(
    'results: by rank',
    await filterResults('tiger'),
    named('Cub Car', { 1: 300, 6: 1200 }),
  );
  check(
    'results: exclude prelims',
    await filterResults('cub&exclude=10'),
    named('Cub Car', {
      1: 200,
      2: 400,
      5: 500,
      3: 600,
      6: 600,
      7: 700,
      4: 800,
      8: 800,
    }),
  );
  check(
    'results: exclude prelims and semifinals',
    await filterResults('cub&exclude=10,20'),
    named('Cub Car', hundreds(4)),
  );
  check(
    'results: include and exclude the same stage is rejected',
    await filterResults('cub,20&exclude=20'),
    {
      status: 400,
      message: 'Cannot include and exclude the same raceType',
    },
  );
  check(
    'results: unknown filter is rejected',
    (await filterResults('bogus')).status,
    400,
  );
  check(
    'results: unknown exclude is rejected',
    (await filterResults('cub&exclude=99')).status,
    400,
  );

  // --- Race generation is all-or-nothing (#79). Kept last: it leaves the
  // HeatLane ID sequence broken. Pointing the sequence back at an id that's
  // already taken makes the heat-lane insert fail after the race row is
  // written. Nothing from the failed attempt should be left behind.
  const rowCounts = async () => {
    const counts = {};
    for (const p of ['race', 'heat-lane', 'car', 'racer']) {
      counts[p] = (await call('GET', `/api/${p}`)).json?.length;
    }
    return counts;
  };
  const before = await rowCounts();
  sql(`SELECT setval(pg_get_serial_sequence('"HeatLane"', 'id'), 1, false);`);
  const failedRace = await call('POST', '/api/race', {
    raceName: 'smoke rollback',
    raceType: 10,
    racerType: 'cub',
  });
  check(
    'race generation: forced heat-lane failure is reported',
    failedRace.status >= 400,
    true,
  );
  check(
    'race generation: failure leaves no race or lanes',
    await rowCounts(),
    before,
  );

  // --- Restoring from a backup with load-db.ts (#156). Exports keep their ids,
  // so load-db.ts has to move each table's id sequence past them. Start from
  // what a fresh database looks like: empty tables, sequences at 1. Then load
  // the fixtures (ids 1-10, races 1-6) and make sure new rows still get ids.
  // heatlane is lowercase, as in the export file name.
  check('restore: clear the database', await script('clear-db.ts'), true);
  for (const table of ['Racer', 'Car', 'Race', 'HeatLane']) {
    sql(`ALTER SEQUENCE "${table}_id_seq" RESTART WITH 1;`);
  }
  for (const [file, table] of [
    ['racer_small.json', 'racer'],
    ['car_small.json', 'car'],
    ['race_small.json', 'race'],
    ['heatlane_small.json', 'heatlane'],
  ]) {
    check(
      `restore: load ${file}`,
      await script('load-db.ts', `test/fixtures/${file}`, table),
      true,
    );
  }
  const newRacer = await call('POST', '/api/racer', {
    name: 'Smoke Restored',
    den: '1',
    rank: 'lion',
    racerType: 'cub',
  });
  check('restore: create a racer afterwards', newRacer.status, 201);
  const newCar = await call('POST', '/api/car', {
    name: 'Smoke Restored Car',
    weight: 5,
    racerId: newRacer.json?.id,
    year: 2026,
    image: '',
  });
  check('restore: create a car afterwards', newCar.status, 201);
  check(
    'restore: generate a race afterwards',
    (
      await call('POST', '/api/race', {
        raceName: 'smoke restored',
        raceType: 10,
        racerType: 'cub',
      })
    ).status,
    201,
  );

  // --- Backup and restore (#94). The database holds the restored fixtures plus
  // the racer, car and race created above. Back it up, empty it, restore, and
  // check the same data comes back.
  const snapshot = async () => ({
    racers: (await call('GET', '/api/racer')).json,
    cars: (await call('GET', '/api/car')).json,
    races: (await call('GET', '/api/race')).json,
    results: (await call('GET', '/api/results?include=cub')).json,
    config: (await call('GET', '/api/competition/config')).json,
  });
  check(
    'backup: a participant cannot download it',
    (await call('GET', '/api/admin/backup', undefined, participant)).status,
    403,
  );
  check(
    'backup: a participant cannot export CSV',
    (await call('GET', '/api/admin/export/racers.csv', undefined, participant)).status,
    403,
  );
  for (const name of ['racers', 'cars', 'results']) {
    const res = await fetch(base + `/api/admin/export/${name}.csv`, { headers: auth });
    const text = await res.text();
    check(`export: ${name}.csv is a CSV with rows`, [res.status, res.headers.get('content-type')?.startsWith('text/csv'), text.split('\r\n').length > 2], [200, true, true]);
  }
  const beforeBackup = await snapshot();
  const backupRes = await call('GET', '/api/admin/backup');
  check('backup: organizer downloads a backup', [backupRes.status, backupRes.json?.version, Object.keys(backupRes.json?.tables ?? {}).length], [200, 1, 7]);

  const upload = (confirm, backup) => {
    const fd = new FormData();
    fd.append('file', new Blob([JSON.stringify(backup)], { type: 'application/json' }), 'backup.json');
    if (confirm !== undefined) fd.append('confirm', confirm);
    return fd;
  };
  check(
    'restore: refused while the database has data',
    (await call('POST', '/api/admin/restore', upload('RESTORE', backupRes.json))).status,
    409,
  );
  check('restore: clear the database', await script('clear-db.ts'), true);
  check(
    'restore: refused without the typed confirmation',
    (await call('POST', '/api/admin/restore', upload('nope', backupRes.json))).status,
    400,
  );
  check(
    'restore: refused when a row points at a missing racer',
    (
      await call('POST', '/api/admin/restore', upload('RESTORE', {
        ...backupRes.json,
        tables: { ...backupRes.json.tables, car: backupRes.json.tables.car.map((c) => ({ ...c, racerId: 99999 })) },
      }))
    ).status,
    400,
  );
  check(
    'restore: a participant cannot restore',
    (await call('POST', '/api/admin/restore', upload('RESTORE', backupRes.json), participant)).status,
    403,
  );
  check(
    'restore: loads the backup into the empty database',
    (await call('POST', '/api/admin/restore', upload('RESTORE', backupRes.json))).status,
    201,
  );
  check('restore: the same data and results are back', await snapshot(), beforeBackup);
  const again = await call('POST', '/api/racer', { name: 'After Restore', den: '1', rank: 'lion', racerType: 'cub' });
  check('restore: new racers get fresh ids afterwards', again.status, 201);

  return results;
}

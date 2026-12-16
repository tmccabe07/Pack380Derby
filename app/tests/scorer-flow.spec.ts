import { test, expect, Page } from '@playwright/test';

// Scorer flow (#88): a heat saves in one request, a scored heat opens as
// "Saved" until Edit is pressed, and Enter saves and moves on to the next
// unscored heat in the same stage and division. The API is mocked, with the
// heats kept in memory so saves and "next heat" behave like the server.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

interface Lane {
  id: number;
  lane: number;
  result: number | null;
  carId: number;
  heatId: number;
  raceId: number;
  raceType: number;
  racerType: string;
  car: { id: number; name: string; racerId: number; racer: { name: string } };
}

// Cub preliminary: race 4 has heats 1 (3 cars) and 2 (2 cars), race 5 has
// heat 1 (2 cars). Scoring all three heats is one full round.
function prelimLanes(): Lane[] {
  return [
    [4, 0, 1, 1],
    [4, 0, 2, 2],
    [4, 0, 3, 3],
    [4, 1, 1, 4],
    [4, 1, 2, 5],
    [5, 0, 1, 6],
    [5, 0, 2, 7],
  ].map(([raceId, heatId, lane, carId], i) => ({
    id: 100 + i,
    lane,
    result: null,
    carId,
    heatId,
    raceId,
    raceType: 10,
    racerType: 'cub',
    car: { id: carId, name: `Car ${carId}`, racerId: carId, racer: { name: `Racer ${carId}` } },
  }));
}

interface MockOptions {
  lanes?: Lane[];
  // Races already created from race 4's results.
  laterRaces?: unknown[];
  // Make the next save fail as if the connection dropped.
  failSave?: boolean;
}

async function mockApi(page: Page, options: MockOptions = {}) {
  const lanes = options.lanes ?? prelimLanes();
  const saves: unknown[] = [];
  // Where the current heat was pointed ("Save and next heat" or "Now racing"), in order.
  const pointerMoves: Array<{ raceId: number; heatId: number }> = [];
  let failSave = options.failSave ?? false;
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 3, usableLanes: [1, 2, 3], usableLaneCount: 3, semifinalMultiplier: 2, finalMultiplier: 1 });
    }

    if (path.endsWith('/api/competition/current-heat')) {
      if (request.method() === 'PUT') pointerMoves.push(request.postDataJSON());
      const last = pointerMoves[pointerMoves.length - 1];
      return json({ current: last ? { ...last, raceName: 'prelim', raceType: 10, racerType: 'cub', lanes: [] } : null });
    }

    const heatMatch = path.match(/\/api\/race\/(\d+)\/heat\/(\d+)(\/results|\/next)?$/);
    if (heatMatch) {
      const raceId = Number(heatMatch[1]);
      const heatId = Number(heatMatch[2]);
      const heat = lanes.filter((l) => l.raceId === raceId && l.heatId === heatId);
      if (heatMatch[3] === '/results') {
        const body = request.postDataJSON() as { results: Array<{ laneId: number; result: number }> };
        saves.push(body);
        if (failSave) {
          failSave = false;
          return json({ message: 'Internal server error' }, 500);
        }
        for (const { laneId, result } of body.results) {
          const lane = lanes.find((l) => l.id === laneId);
          if (lane) lane.result = result;
        }
        return json(heat);
      }
      if (heatMatch[3] === '/next') {
        const unscored = [...new Set(lanes.filter((l) => l.result === null).map((l) => `${l.raceId}:${l.heatId}`))]
          .map((k) => k.split(':').map(Number))
          .map(([r, h]) => ({ raceId: r, heatId: h }))
          .filter((h) => !(h.raceId === raceId && h.heatId === heatId));
        return json({ next: unscored[0] ?? null });
      }
      return json(heat);
    }
    if (/\/api\/race\/4\/later-races$/.test(path)) return json(options.laterRaces ?? []);
    return json([]);
  });
  return { lanes, saves, pointerMoves };
}

/** Types places into the focused heat using only the keyboard; Enter saves. */
async function typePlaces(page: Page, places: number[]) {
  for (let i = 0; i < places.length; i++) {
    await page.keyboard.type(String(places[i]));
    await page.keyboard.press(i === places.length - 1 ? 'Enter' : 'Tab');
  }
}

test('a full round can be scored from the keyboard', async ({ page }) => {
  const { lanes, saves, pointerMoves } = await mockApi(page);
  await page.goto(`${APP}/races/4/heats/0`);

  // The cursor starts in the first place field.
  await expect(page.getByLabel('Place for lane 1')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Save and next heat' })).toBeVisible();
  await typePlaces(page, [2, 3, 1]);

  await expect(page).toHaveURL(/\/races\/4\/heats\/1$/);
  await expect(page.getByLabel('Place for lane 1')).toBeFocused();
  // Save and next pointed displays at this heat.
  await expect(page.getByTestId('now-racing')).toBeVisible();
  await typePlaces(page, [1, 2]);

  // On to the other race in the same stage.
  await expect(page).toHaveURL(/\/races\/5\/heats\/0$/);
  await expect(page.getByLabel('Place for lane 1')).toBeFocused();
  // The round's last heat has no next heat, so only Save Heat is offered.
  await expect(page.getByRole('button', { name: 'Save and next heat' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save Heat' })).toBeVisible();
  await typePlaces(page, [2, 1]);

  await expect(page.getByTestId('heat-message')).toHaveText('Saved. All heats in this stage are scored.');
  await expect(page.getByTestId('heat-saved')).toBeVisible();
  // One request per heat, and every lane has its place.
  expect(saves).toHaveLength(3);
  expect(lanes.map((l) => l.result)).toEqual([2, 3, 1, 1, 2, 2, 1]);
  // The current heat followed each move; the last heat has no next, so it stays there.
  expect(pointerMoves).toEqual([
    { raceId: 4, heatId: 1 },
    { raceId: 5, heatId: 0 },
  ]);
});

test('duplicate places are flagged as they are typed and not saved', async ({ page }) => {
  const { saves } = await mockApi(page);
  await page.goto(`${APP}/races/4/heats/0`);

  // Wait for the cursor before typing, or early keystrokes are lost.
  await expect(page.getByLabel('Place for lane 1')).toBeFocused();
  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  // No need to leave the field: the error shows straight away.
  await expect(page.getByText('Duplicate place')).toBeVisible();

  await page.keyboard.press('Enter');
  await expect(page.getByTestId('heat-message')).toHaveText('Not saved. Fix the places marked in red.');
  expect(saves).toHaveLength(0);
});

test('a failed save tells the scorer and keeps what they typed', async ({ page }) => {
  const { lanes } = await mockApi(page, { failSave: true });
  await page.goto(`${APP}/races/4/heats/0`);

  // Wait for the cursor before typing, or early keystrokes are lost.
  await expect(page.getByLabel('Place for lane 1')).toBeFocused();
  await typePlaces(page, [2, 3, 1]);

  await expect(page.getByTestId('heat-message')).toHaveText('Not saved: Could not save the heat. Nothing was saved; try again.');
  await expect(page).toHaveURL(/\/races\/4\/heats\/0$/);
  await expect(page.getByLabel('Place for lane 2')).toHaveValue('3');
  expect(lanes.filter((l) => l.raceId === 4 && l.heatId === 0).map((l) => l.result)).toEqual([null, null, null]);
});

test('a scored heat opens as saved and needs Edit to change', async ({ page }) => {
  const lanes = prelimLanes();
  lanes[0].result = 2;
  lanes[1].result = 3;
  lanes[2].result = 1;
  await mockApi(page, {
    lanes,
    laterRaces: [{ id: 8, raceType: 20, racerType: 'cub', numLanes: 3 }],
  });
  await page.goto(`${APP}/races/4/heats/0`);

  await expect(page.getByTestId('heat-saved')).toBeVisible();
  await expect(page.getByLabel('Place for lane 1')).toHaveCount(0);
  await expect(page.getByTestId('later-races-warning')).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByLabel('Place for lane 1')).toHaveValue('2');
  // The semifinal was already built from these results.
  await expect(page.getByTestId('later-races-warning')).toContainText('Already used to create Semifinal (race 8).');

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('heat-saved')).toBeVisible();
});

test('Now racing points displays at the first heat of a round', async ({ page }) => {
  const { pointerMoves } = await mockApi(page);
  await page.goto(`${APP}/races/4/heats/0`);

  // Nothing is current yet, so the scorer is offered the button.
  await expect(page.getByRole('button', { name: 'Now racing' })).toBeVisible();
  await expect(page.getByTestId('now-racing')).toHaveCount(0);
  await page.getByRole('button', { name: 'Now racing' }).click();

  await expect(page.getByTestId('now-racing')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Now racing' })).toHaveCount(0);
  expect(pointerMoves).toEqual([{ raceId: 4, heatId: 0 }]);
});

test('Next heat moves on from a saved heat without saving it again (#170)', async ({ page }) => {
  const lanes = prelimLanes();
  // Heat 1 of race 4 was saved with plain Save Heat.
  lanes[0].result = 2;
  lanes[1].result = 3;
  lanes[2].result = 1;
  const { saves, pointerMoves } = await mockApi(page, { lanes });
  await page.goto(`${APP}/races/4/heats/0`);

  await expect(page.getByTestId('heat-saved')).toBeVisible();
  const next = page.getByRole('button', { name: 'Next heat →' });
  await expect(next).toBeVisible();
  // Keyboard reachable: focus it and press Enter.
  await next.focus();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/races\/4\/heats\/1$/);
  await expect(page.getByTestId('now-racing')).toBeVisible();
  expect(pointerMoves).toEqual([{ raceId: 4, heatId: 1 }]);
  // Nothing was saved again.
  expect(saves).toHaveLength(0);
});

test('Next heat is hidden on the round\'s last heat (#170)', async ({ page }) => {
  // Every heat is scored, so race 5 heat 1 is the round's last.
  const lanes = prelimLanes().map((l, i) => ({ ...l, result: (i % 3) + 1 }));
  lanes[3].result = 1;
  lanes[4].result = 2;
  lanes[5].result = 1;
  lanes[6].result = 2;
  await mockApi(page, { lanes });
  await page.goto(`${APP}/races/5/heats/0`);

  await expect(page.getByTestId('heat-saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next heat →' })).toHaveCount(0);
});

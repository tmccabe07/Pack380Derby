import { test, expect, Page } from '@playwright/test';

// "Now racing" projector display (#90). It follows the server's current-heat
// pointer (#88). The API is mocked, and each test moves the pointer or saves
// places by changing the mock's state, the way the scorer's tablet would.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

interface Lane {
  lane: number;
  carId: number;
  result: number | null;
}

const NAMES: Record<number, [string, string]> = {
  1: ['Rocket', 'Timmy Johnson'],
  2: ['Blue Bolt', 'Sarah Martinez'],
  3: ['Zoom', 'Ali Khan'],
  4: ['Comet', 'Jo Park'],
  5: ['Arrow', 'Sam Lee'],
  6: ['Flash', 'Max Ortiz'],
};

interface MockState {
  usableLanes: number[];
  // Heats of cub preliminary race 4, keyed by heat ID.
  heats: Record<number, Lane[]>;
  current: number | null;
}

function laneRows(heatId: number, lanes: Lane[]) {
  return lanes.map((l) => ({
    id: 100 + heatId * 10 + l.lane,
    lane: l.lane,
    result: l.result,
    carId: l.carId,
    heatId,
    raceId: 4,
    raceType: 10,
    racerType: 'cub',
    car: { id: l.carId, carNumber: l.carId, name: NAMES[l.carId][0], racerId: l.carId, racer: { id: l.carId, name: NAMES[l.carId][1] } },
  }));
}

async function mockApi(page: Page, state: MockState) {
  await page.addInitScript(() => window.localStorage.setItem('shared_password', 'test'));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'participant' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: state.usableLanes, usableLaneCount: state.usableLanes.length, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (path.endsWith('/api/competition/current-heat')) {
      if (state.current === null) return json({ current: null });
      const heatId = state.current;
      return json({
        current: {
          raceId: 4,
          heatId,
          raceName: 'prelim',
          raceType: 10,
          racerType: 'cub',
          lanes: state.heats[heatId].map((l) => ({
            lane: l.lane,
            carId: l.carId,
            carNumber: l.carId,
            carName: NAMES[l.carId][0],
            racerName: NAMES[l.carId][1],
            result: l.result,
          })),
        },
      });
    }
    if (path.endsWith('/api/race/4/heats')) {
      return json(Object.entries(state.heats).flatMap(([heatId, lanes]) => laneRows(Number(heatId), lanes)));
    }
    const heatMatch = path.match(/\/api\/race\/4\/heat\/(\d+)(\/next)?$/);
    if (heatMatch) {
      const heatId = Number(heatMatch[1]);
      if (heatMatch[2]) {
        const next = Object.keys(state.heats)
          .map(Number)
          .find((h) => h !== heatId && state.heats[h].some((l) => l.result === null));
        return json({ next: next === undefined ? null : { raceId: 4, heatId: next } });
      }
      return json(laneRows(heatId, state.heats[heatId]));
    }
    const carMatch = path.match(/\/api\/car\/(\d+)$/);
    if (carMatch) {
      const id = Number(carMatch[1]);
      return json({ id, carNumber: id, name: NAMES[id][0], image: '', racerId: id, racer: { id, name: NAMES[id][1] } });
    }
    if (path.endsWith('/api/car/byRacerType/cub')) {
      return json(Object.entries(NAMES).map(([id, [name, racer]]) => ({ id: Number(id), carNumber: Number(id), name, image: '', racerId: Number(id), racer: { id: Number(id), name: racer } })));
    }
    if (path.endsWith('/api/results')) {
      // Totals from every scored lane: lower is better.
      const totals = new Map<number, number>();
      for (const lanes of Object.values(state.heats)) {
        for (const l of lanes) if (l.result) totals.set(l.carId, (totals.get(l.carId) ?? 0) + l.result * 100);
      }
      return json([...totals].map(([carId, weightedTotal]) => ({ carId, weightedTotal, rank: 'lion', raceType: 10 })));
    }
    return json([]);
  });
}

/** The page fits the screen: no scrolling and every lane tile fully visible. */
async function expectFitsScreen(page: Page) {
  const size = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  expect(size.scrollW).toBeLessThanOrEqual(size.w);
  expect(size.scrollH).toBeLessThanOrEqual(size.h);
  const tiles = page.getByTestId('lane-tile');
  for (let i = 0; i < (await tiles.count()); i++) {
    await expect(tiles.nth(i)).toBeInViewport({ ratio: 1 });
  }
}

test.describe('1920x1080 projector', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('shows the current heat in big lane tiles with empty lanes and on deck', async ({ page }, testInfo) => {
    await mockApi(page, {
      usableLanes: [1, 2, 3, 4, 5, 6],
      heats: {
        0: [{ lane: 1, carId: 1, result: null }, { lane: 2, carId: 2, result: null }, { lane: 4, carId: 3, result: null }, { lane: 6, carId: 4, result: null }],
        1: [{ lane: 1, carId: 5, result: null }, { lane: 2, carId: 6, result: null }],
      },
      current: 0,
    });
    await page.goto(`${APP}/display/now-racing`);

    await expect(page.getByTestId('display-title')).toHaveText('Cub Preliminary · Heat 1');
    const tiles = page.getByTestId('lane-tile');
    await expect(tiles).toHaveCount(6);
    // Lane 1 on the left, empty lanes shown as empty.
    await expect(tiles.nth(0)).toContainText('Lane 1');
    await expect(tiles.nth(0)).toContainText('#1');
    await expect(tiles.nth(0)).toContainText('Rocket');
    await expect(tiles.nth(0)).toContainText('Timmy J.');
    await expect(tiles.nth(2)).toContainText('empty');
    await expect(tiles.nth(4)).toContainText('empty');
    await expect(page.getByTestId('on-deck')).toContainText('Heat 2');
    await expect(page.getByTestId('on-deck')).toContainText('Arrow');
    // No sidebar or navigation.
    await expect(page.getByRole('navigation')).toHaveCount(0);

    await expectFitsScreen(page);
    // Readable from the back of a hall: car numbers at least 60px tall.
    const numberSize = await tiles.nth(0).getByText('#1', { exact: true }).last().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(numberSize).toBeGreaterThanOrEqual(60);
    // Reference image for a person to check; a pixel comparison will be added once Playwright runs in CI.
    await testInfo.attach('now-racing-1080p', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('shows a saved heat\'s places, then the next heat, and keeps them in the last-heat strip', async ({ page }) => {
    const state: MockState = {
      usableLanes: [1, 2, 3, 4],
      heats: {
        0: [{ lane: 1, carId: 1, result: null }, { lane: 2, carId: 2, result: null }],
        1: [{ lane: 1, carId: 3, result: null }, { lane: 2, carId: 4, result: null }],
        2: [{ lane: 1, carId: 5, result: null }, { lane: 2, carId: 6, result: null }],
      },
      current: 0,
    };
    await mockApi(page, state);
    await page.goto(`${APP}/display/now-racing`);
    await expect(page.getByTestId('display-title')).toHaveText('Cub Preliminary · Heat 1');

    // The scorer saves heat 1 (car 2 wins) with "Save and next heat".
    state.heats[0][0].result = 2;
    state.heats[0][1].result = 1;
    state.current = 1;

    // Within 3 seconds the big tiles show heat 1's places...
    await expect(page.getByRole('heading', { name: 'RESULTS' })).toBeVisible({ timeout: 3000 });
    await expect(page.getByTestId('tile-place')).toHaveText(['2nd', '1st']);
    // ...then the heat now racing, with heat 1's places kept in the strip.
    await expect(page.getByRole('heading', { name: 'NOW RACING' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('display-title')).toHaveText('Cub Preliminary · Heat 2');
    const last = page.getByTestId('last-heat');
    await expect(last).toContainText('Heat 1');
    await expect(last.locator('li').first()).toContainText('1st #2 Blue Bolt');
    await expect(page.getByTestId('on-deck')).toContainText('Heat 3');
  });

  test('opened partway through a race, shows the last scored heat', async ({ page }) => {
    await mockApi(page, {
      usableLanes: [1, 2, 3, 4],
      heats: {
        0: [{ lane: 1, carId: 1, result: 2 }, { lane: 2, carId: 2, result: 1 }],
        1: [{ lane: 1, carId: 3, result: null }, { lane: 2, carId: 4, result: null }],
      },
      current: 1,
    });
    await page.goto(`${APP}/display/now-racing`);

    await expect(page.getByTestId('display-title')).toHaveText('Cub Preliminary · Heat 2');
    const last = page.getByTestId('last-heat');
    await expect(last).toContainText('Heat 1');
    await expect(last.locator('li').first()).toContainText('1st #2 Blue Bolt');
  });

  test('shows provisional standings between rounds', async ({ page }) => {
    await mockApi(page, {
      usableLanes: [1, 2, 3, 4],
      heats: {
        0: [{ lane: 1, carId: 1, result: 2 }, { lane: 2, carId: 2, result: 1 }],
      },
      current: 0,
    });
    await page.goto(`${APP}/display/now-racing`);

    await expect(page.getByRole('heading', { name: 'ROUND COMPLETE' })).toBeVisible();
    const standings = page.getByTestId('standings-slide');
    await expect(standings).toContainText('Provisional standings');
    await expect(standings.locator('li').first()).toContainText('1st');
    await expect(standings.locator('li').first()).toContainText('Blue Bolt');
    await expect(page.getByTestId('on-deck')).toContainText('End of round');
  });

  test('waits for the first heat to be set', async ({ page }) => {
    await mockApi(page, { usableLanes: [1, 2, 3, 4], heats: {}, current: null });
    await page.goto(`${APP}/display/now-racing`);
    await expect(page.getByText('Racing will start soon')).toBeVisible();
  });
});

test.describe('1280x720 projector', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('a 4-lane heat fits the screen', async ({ page }, testInfo) => {
    await mockApi(page, {
      usableLanes: [1, 2, 3, 4],
      heats: {
        0: [{ lane: 1, carId: 1, result: null }, { lane: 2, carId: 2, result: null }, { lane: 3, carId: 3, result: null }, { lane: 4, carId: 4, result: null }],
      },
      current: 0,
    });
    await page.goto(`${APP}/display/now-racing`);

    await expect(page.getByTestId('lane-tile')).toHaveCount(4);
    await expectFitsScreen(page);
    await testInfo.attach('now-racing-720p', { body: await page.screenshot(), contentType: 'image/png' });
  });
});

import { test, expect, Page } from '@playwright/test';

// Empty lanes (#86): a heat only has rows for lanes with a car. The race page
// shows the other usable lanes as "empty", and places run from 1 to the number
// of cars. Scoring happens on the single-heat page (#172). The API is mocked so no database is needed.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

// Heat 1 on a 6-lane track: 4 cars on lanes 1, 2, 4 and 6; lanes 3 and 5 empty.
const lanes = [1, 2, 4, 6].map((lane, i) => ({
  id: 100 + i,
  lane,
  result: null,
  carId: 10 + i,
  heatId: 0,
  raceId: 1,
  raceType: 10,
  racerType: 'cub',
  car: { id: 10 + i, name: `Car ${10 + i}`, racerId: 20 + i, racer: { name: `Racer ${20 + i}` } },
}));

async function mockApi(page: Page, patched: string[]) {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (path.endsWith('/api/race/1/heats')) return json(lanes);
    if (path.endsWith('/api/race/1/heat/0')) return json(lanes);
    if (path.endsWith('/api/race/1')) {
      return json({ id: 1, raceName: 'preliminary', raceType: 10, racerType: 'cub', numLanes: 6 });
    }
    // The whole heat is saved in one request (#88).
    if (route.request().method() === 'PUT' && path.endsWith('/api/race/1/heat/0/results')) {
      const body = route.request().postDataJSON() as { results: Array<{ laneId: number; result: number }> };
      for (const r of body.results) patched.push(`${r.laneId}/${r.result}`);
      return json(lanes.map((l) => ({ ...l, result: body.results.find((r) => r.laneId === l.id)?.result })));
    }
    return json([]);
  });
}

test('race page shows empty lanes and is read-only', async ({ page }) => {
  await mockApi(page, []);
  await page.goto(`${APP}/races/1`);

  const empty = page.getByTestId('empty-lane');
  await expect(empty).toHaveCount(2);
  await expect(empty.nth(0)).toContainText('3');
  await expect(empty.nth(0)).toContainText('empty');
  await expect(empty.nth(1)).toContainText('5');
  await expect(empty.locator('input')).toHaveCount(0);
  // The race page doesn't score: no place inputs or Save button (#172).
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save Heat' })).toHaveCount(0);
});

test('a heat with two empty lanes accepts places 1 to 4 only', async ({ page }) => {
  const patched: string[] = [];
  await mockApi(page, patched);
  await page.goto(`${APP}/races/1/heats/0`);

  const places = page.getByRole('spinbutton');
  await expect(places).toHaveCount(4);
  await places.nth(0).fill('5');
  await expect(page.getByText('Place must be 1-4')).toBeVisible();
  await page.getByRole('button', { name: 'Save Heat' }).click();
  await expect(page.getByTestId('heat-message')).toHaveText('Not saved. Fix the places marked in red.');
  expect(patched).toEqual([]);

  for (const [i, place] of ['2', '1', '4', '3'].entries()) await places.nth(i).fill(place);
  await page.getByRole('button', { name: 'Save Heat' }).click();
  await expect(page.getByTestId('heat-saved')).toBeVisible();
  // Only the four cars are saved; empty lanes have nothing to save.
  expect(patched.sort()).toEqual(['100/2', '101/1', '102/4', '103/3']);
});

test('printed heat sheet lists empty lanes', async ({ page }) => {
  await mockApi(page, []);
  await page.goto(`${APP}/races/1/print`);

  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(2)).toContainText('empty');
  await expect(rows.nth(4)).toContainText('empty');
  await expect(rows.nth(3)).toContainText('Car 12');
});

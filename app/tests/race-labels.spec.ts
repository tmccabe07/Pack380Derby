import { test, expect } from '@playwright/test';

// Race and heat labels (#92): the Races screen words each race by its own
// division and round, heat numbers start at 1, and the signed-in racer's row
// is highlighted. The API is mocked so no database is needed.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

const lane = (raceId: number, heatId: number, laneNo: number, carId: number, racerType: string) => ({
  id: raceId * 100 + carId,
  raceId,
  heatId,
  lane: laneNo,
  carId,
  result: null,
  raceType: 10,
  racerType,
  // Sibling and adult racers have no den rank.
  car: { id: carId, name: `Car ${carId}`, racerId: carId, racer: { name: `Racer ${carId}`, rank: racerType === 'cub' ? 'wolf' : null } },
});

const races = [
  { id: 2, raceType: 10, racerType: 'cub', rank: 'cub', numLanes: 4, groupByRank: false },
  { id: 3, raceType: 10, racerType: 'cub', rank: 'cub', numLanes: 4, groupByRank: false },
  { id: 4, raceType: 10, racerType: 'sibling', rank: 'cub', numLanes: 4, groupByRank: false },
];
const heats: Record<number, unknown[]> = {
  2: [lane(2, 0, 1, 11, 'cub')],
  3: [lane(3, 0, 1, 12, 'cub')],
  4: [lane(4, 0, 1, 13, 'sibling')],
};

test('races page names each race by division and round, with 1-based heats', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ json: body });
    if (url.pathname.endsWith('/api/auth/me')) return json({ role: 'participant' });
    const byType = url.pathname.match(/\/api\/race\/round\/(\d+)$/);
    if (byType) return json(races.filter((r) => r.raceType === Number(byType[1])));
    const raceHeats = url.pathname.match(/\/api\/race\/(\d+)\/heats$/);
    if (raceHeats) return json(heats[Number(raceHeats[1])] ?? []);
    return json([]);
  });
  await page.goto(`${APP}/races`);

  await expect(page.getByRole('heading', { name: 'Race #2 - Cub Preliminary, Round 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Race #3 - Cub Preliminary, Round 2' })).toBeVisible();
  // The sibling race is its own division's first round, and its heats are not "Cub Heats".
  await expect(page.getByRole('heading', { name: 'Race #4 - Sibling Preliminary, Round 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sibling Heats' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cub Heats' })).toHaveCount(0);
  await expect(page.getByText('Heat 0')).toHaveCount(0);
  await expect(page.getByText('Heat 1').first()).toBeVisible();
});

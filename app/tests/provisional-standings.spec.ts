import { test, expect } from '@playwright/test';

// Provisional standings while a stage has unscored heats (#89). The API is
// mocked so no database is needed.

const progress = { stageHeatsRun: 3, stageHeatsTotal: 4 };
// The server's order: cars that have run all their heats first.
const cubPreliminary = [
  { carId: 2, carName: 'Car 2', weightedTotal: 400, heatsRun: 2, heatsScheduled: 2 },
  { carId: 1, carName: 'Car 1', weightedTotal: 100, heatsRun: 1, heatsScheduled: 2 },
].map((r) => ({ ...r, ...progress }));

test('a leaderboard takes one request, with no lookups per row', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    if (url.pathname.endsWith('/api/auth/me')) return route.fulfill({ json: { role: 'participant' } });
    if (url.pathname.endsWith('/api/results') && url.searchParams.get('include') === '10,cub') {
      return route.fulfill({
        json: cubPreliminary.map((r) => ({ ...r, carNumber: 40 + r.carId, racerId: r.carId, racerName: `Racer ${r.carId}` })),
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/');

  const rows = page.getByTestId('leaderboard-10-cub').locator('tbody tr');
  await expect(rows.nth(0)).toContainText('#42 Car 2');
  await expect(rows.nth(0)).toContainText('Racer 2');
  expect(requests.filter((r) => r.endsWith('include=10,cub'))).toHaveLength(1);
  expect(requests.filter((r) => /\/api\/(car|racer)\/\d+/.test(r))).toEqual([]);
});

test('the leaderboard says it is provisional and gives no place to an unfinished car', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/api/auth/me')) return route.fulfill({ json: { role: 'participant' } });
    if (url.pathname.endsWith('/api/results') && url.searchParams.get('include') === '10,cub') {
      return route.fulfill({ json: cubPreliminary });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/');

  const board = page.getByTestId('leaderboard-10-cub');
  await expect(board.getByTestId('provisional')).toHaveText('Provisional: 3 of 4 heats run');
  const rows = board.locator('tbody tr');
  await expect(rows.nth(0).locator('td').first()).toHaveText('1');
  await expect(rows.nth(1).locator('td').first()).toHaveText('—');
  await expect(rows.nth(1)).toContainText('1 of 2 heats run');
});

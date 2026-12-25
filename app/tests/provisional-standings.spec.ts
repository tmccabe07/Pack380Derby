import { test, expect } from '@playwright/test';

// Provisional standings while a stage has unscored heats (#89). The API is
// mocked so no database is needed.

const progress = { stageHeatsRun: 3, stageHeatsTotal: 4 };
// The server's order: cars that have run all their heats first.
const cubPreliminary = [
  { carId: 2, carName: 'Car 2', weightedTotal: 400, heatsRun: 2, heatsScheduled: 2 },
  { carId: 1, carName: 'Car 1', weightedTotal: 100, heatsRun: 1, heatsScheduled: 2 },
].map((r) => ({ ...r, ...progress }));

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

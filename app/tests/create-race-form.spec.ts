import { test, expect } from '@playwright/test';

// Create Race form (#161): race type and racer type are inputs (plus lane mode and rounds for
// preliminary, #98), and the usable lanes are shown read-only.
// The API is mocked.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

for (const racerType of ['cub', 'sibling', 'adult']) {
  test(`create preliminary race posts lane rotation with 3 rounds (${racerType})`, async ({ page }) => {
    await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
    let posted: unknown = null;
    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const json = (body: unknown) => route.fulfill({ status: 200, json: body });
      if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
      if (path.endsWith('/api/competition/config')) {
        return json({ numLanes: 6, usableLanes: [1, 2, 4], usableLaneCount: 3, semifinalMultiplier: 2, finalMultiplier: 1 });
      }
      if (path.endsWith('/api/race') && req.method() === 'POST') {
        posted = req.postDataJSON();
        return json({ id: 5, raceType: 10, racerType, numLanes: 6 });
      }
      return json([]);
    });
    await page.goto(`${APP}/races/create`);

    await expect(page.getByText('Number of Lanes')).toHaveCount(0);
    await expect(page.getByText('Group by Rank')).toHaveCount(0);
    await expect(page.getByTestId('usable-lanes')).toContainText('1, 2, 4');
    await expect(page.getByRole('link', { name: /competition settings/i })).toHaveAttribute('href', '/competition');

    await page.getByRole('combobox').nth(1).selectOption(racerType);
    await page.getByRole('button', { name: 'Create Race' }).click();
    await expect.poll(() => posted).toEqual({ raceType: 10, racerType, laneMode: 'rotation', rounds: 3 });
  });
}

// Lane assignment (#98): rounds are chosen only for rotation, and non-preliminary stages send neither field.
test('lane mode and rounds can be changed, and are hidden for later stages', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  const posted: unknown[] = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (path.endsWith('/api/race') && req.method() === 'POST') {
      posted.push(req.postDataJSON());
      return json({ id: 5, raceType: 10, racerType: 'cub', numLanes: 6 });
    }
    return json([]);
  });
  await page.goto(`${APP}/races/create`);

  await page.getByLabel('Rounds per car').fill('6');
  await page.getByRole('button', { name: 'Create Race' }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ raceType: 10, racerType: 'cub', laneMode: 'rotation', rounds: 6 });

  await page.goto(`${APP}/races/create`);
  await page.getByLabel('Lane assignment').selectOption('random');
  await expect(page.getByLabel('Rounds per car')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create Race' }).click();
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1]).toEqual({ raceType: 10, racerType: 'cub', laneMode: 'random' });

  await page.goto(`${APP}/races/create`);
  await page.getByRole('combobox').first().selectOption('20');
  await expect(page.getByLabel('Lane assignment')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create Race' }).click();
  await expect.poll(() => posted.length).toBe(3);
  expect(posted[2]).toEqual({ raceType: 20, racerType: 'cub' });
});

import { test, expect } from '@playwright/test';

// Create Race form (#161): only race type and racer type are inputs, the usable
// lanes are shown read-only, and only raceType and racerType are posted.
// The API is mocked.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

for (const racerType of ['cub', 'sibling', 'adult']) {
  test(`create race posts only raceType and racerType (${racerType})`, async ({ page }) => {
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
    await expect.poll(() => posted).toEqual({ raceType: 10, racerType });
  });
}

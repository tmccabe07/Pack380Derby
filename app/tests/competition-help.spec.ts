import { test, expect } from '@playwright/test';

// Lane and multiplier help text (#151): the competition page explains how
// total lanes, usable lanes and multipliers are used. The API is mocked.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

test('competition page explains lanes and multipliers', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    return json([]);
  });
  await page.goto(`${APP}/competition`);

  const laneHelp = page.getByTestId('lane-help');
  await expect(laneHelp).toContainText('sends 12 cars to the semifinal and 6 to the final');
  await expect(laneHelp).toContainText('If a group has 12 or fewer cars, only 6 move on to the semifinal');
  await expect(laneHelp).toContainText('two heats of 3');
  await expect(page.getByTestId('multiplier-help')).toContainText("only one heat's worth");
});

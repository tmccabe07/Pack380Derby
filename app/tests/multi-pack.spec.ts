import { test, expect } from '@playwright/test';

// Multi-pack events (#103). The API is mocked, so the suite's shared database
// stays a single-pack event.

test('turning on multi-pack makes a new scout need a pack instead of a den', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  let multiPack = false;
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      if (req.method() === 'PUT') multiPack = req.postDataJSON().multiPack;
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1, dens: [], multiPack });
    }
    return json([]);
  });

  await page.goto('/competition');
  const toggle = page.getByLabel('Racers come from several packs');
  await toggle.click();
  await expect(toggle).toBeChecked();

  await page.goto('/racers/create');
  await page.getByLabel('New scout name').fill('Test Scout');
  await expect(page.getByLabel('Den', { exact: true })).toHaveCount(0);
  const save = page.getByRole('button', { name: 'Save Racer' });
  await expect(save).toBeDisabled();
  await page.getByLabel('Pack', { exact: true }).fill('12');
  await expect(save).toBeEnabled();
});

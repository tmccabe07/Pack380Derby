import { test, expect } from '@playwright/test';

// Configured dens (#206). The API is mocked, so the suite's shared database
// keeps no den list.

test('the den list is edited on the competition page and limits the den choices', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  let dens = [{ number: 1, rank: 'lion' }];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      if (req.method() === 'PUT') dens = req.postDataJSON().dens;
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1, dens });
    }
    return json([]);
  });

  await page.goto('/competition');
  await page.getByRole('button', { name: 'Add den' }).click();
  await page.getByLabel('Den number, row 2').fill('5');
  await page.getByLabel('Rank, row 2').selectOption('wolf');
  await page.getByRole('button', { name: 'Save dens' }).click();
  await expect(page.getByText('Dens saved.')).toBeVisible();

  await page.goto('/racers/create');
  await page.getByLabel('New scout name').fill('Test Scout');
  await page.getByLabel('Rank').selectOption('wolf');
  const den = page.getByLabel('Den', { exact: true });
  await expect(den.locator('option')).toHaveText(['Select a den', 'Den 5']);
  await expect(page.getByRole('button', { name: 'Save Racer' })).toBeDisabled();
  await den.selectOption('5');
  await expect(page.getByRole('button', { name: 'Save Racer' })).toBeEnabled();
  // Changing rank drops a den that belongs to another rank.
  await page.getByLabel('Rank').selectOption('lion');
  await expect(den).toHaveValue('');
});

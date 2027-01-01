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

test('registration asks for the pack of a scout who has none, and saves it', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  const scout = { id: 7, name: 'Test Scout', rank: 'wolf', racerType: 'cub', den: '5', pack: null };
  let saved: unknown;
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1, dens: [], multiPack: true });
    }
    if (path.endsWith('/api/racer/search')) return json([scout]);
    if (path.endsWith('/api/racer/7') && req.method() === 'PATCH') {
      saved = req.postDataJSON();
      return json({ ...scout, pack: '12' });
    }
    if (path.endsWith('/api/car') && req.method() === 'POST') return json({ id: 1 });
    return json([]);
  });

  await page.goto('/cars/registration');
  await page.getByRole('button', { name: /register/i }).first().click();
  await page.getByPlaceholder('Type 2+ characters...').fill('Test');
  await page.getByRole('listitem').filter({ hasText: 'Test Scout' }).click();
  await page.getByLabel('Car Name').fill('Test Car');
  await page.getByLabel('Weight (oz)', { exact: true }).fill('5.0');
  const submit = page.getByRole('button', { name: 'Complete Registration' });
  await expect(submit).toBeDisabled();
  await page.getByLabel('Pack', { exact: true }).fill('12');
  await submit.click();
  // The form closes once everything is saved.
  await expect(submit).toHaveCount(0);
  expect(saved).toEqual({ name: 'Test Scout', pack: '12' });
});

test('results can be narrowed to one pack without renumbering places', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  const row = (carId: number, racerName: string, pack: string, place: number) => ({
    carId, carNumber: carId, carName: `Car ${carId}`, racerId: carId, racerName, racerType: 'cub', racerRank: 'wolf', pack, place, weightedTotal: place * 100,
  });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ status: 200, json: body });
    if (url.pathname.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (url.pathname.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1, dens: [], multiPack: true });
    }
    if (url.pathname.endsWith('/api/racer')) return json([{ pack: '12' }, { pack: '380' }]);
    if (url.pathname.endsWith('/api/publication')) return json([{ racerType: 'cub', stage: 30, published: true }]);
    if (url.pathname.endsWith('/api/results') && url.searchParams.get('include') === '30,cub') {
      return json([row(1, 'Ann', '12', 1), row(2, 'Bo', '380', 2)]);
    }
    if (url.pathname.endsWith('/api/results/dens')) return json({ dens: [], ranks: [], semifinalIncluded: false, finalIncluded: false });
    return json([]);
  });

  await page.goto('/results');
  const table = page.getByTestId('leaderboard-30-cub');
  await expect(table.getByRole('row')).toHaveCount(3);
  await page.getByLabel('Show pack').selectOption('380');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table.getByRole('row').nth(1).getByRole('cell').first()).toHaveText('2');
});

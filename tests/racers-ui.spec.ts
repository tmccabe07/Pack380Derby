import { test, expect } from '@playwright/test';

// These tests assume the app is running locally at http://localhost:3001
// and log in as organizer with ORGANIZER_TOKEN from server/dev.env.

async function loginAs(page: import('@playwright/test').Page, path: string) {
  await page.goto(`http://localhost:3001${path}`);
  await page.locator('input[type=password]').fill(process.env.ORGANIZER_TOKEN ?? '');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveTitle(/Pinewood Derby/);
}

test.describe('Register New Racer (#155)', () => {
  test('creates a new scout with rank and den', async ({ page }) => {
    const racerName = `Playwright Scout ${Date.now()}`;
    await loginAs(page, '/racers');
    await page.locator('a[href*="/racers/create"]').click();

    await page.getByLabel('New scout name').fill(racerName);
    await page.getByLabel('Rank').selectOption('lion');
    await page.getByLabel('Den', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Save Racer' }).click();

    await expect(page).toHaveURL(/\/racers$/);
    await expect(page.getByText(racerName)).toBeVisible();
  });

  test('creates a sibling and an adult', async ({ page }) => {
    await loginAs(page, '/racers/create');
    for (const role of ['sibling', 'adult']) {
      const racerName = `Playwright ${role} ${Date.now()}`;
      await page.goto('http://localhost:3001/racers/create');
      await page.getByLabel(new RegExp(`^${role}$`, 'i')).check();
      await page.getByLabel('Name', { exact: true }).fill(racerName);
      await page.getByRole('button', { name: 'Save Racer' }).click();
      await expect(page).toHaveURL(/\/racers$/);
      await expect(page.getByText(racerName)).toBeVisible();
    }
  });

  test('picking an existing scout links to them instead of creating a duplicate', async ({ page }) => {
    const racerName = `Playwright Existing ${Date.now()}`;
    await loginAs(page, '/racers/create');
    await page.getByLabel('New scout name').fill(racerName);
    await page.getByRole('button', { name: 'Save Racer' }).click();
    await expect(page).toHaveURL(/\/racers$/);

    await page.goto('http://localhost:3001/racers/create');
    await page.getByLabel('Search Scout Name').fill(racerName);
    await page.getByText(racerName).first().click();
    await expect(page.getByText(`${racerName} is already registered.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save Racer' })).toBeDisabled();
    await expect(page.getByRole('link', { name: /page$/ })).toBeVisible();
  });
});

test.describe('Add a car from the racer page (#155)', () => {
  test('an organizer can add a car to a racer who has none', async ({ page }) => {
    const racerName = `Playwright Carless ${Date.now()}`;
    await loginAs(page, '/racers/create');
    await page.getByLabel('New scout name').fill(racerName);
    await page.getByRole('button', { name: 'Save Racer' }).click();
    await expect(page).toHaveURL(/\/racers$/);

    await page.getByText(racerName).click();
    await page.getByRole('link', { name: 'Add car' }).click();
    await page.locator('label:has-text("Car Name") + input').fill(`Car ${Date.now()}`);
    await page.getByRole('button', { name: 'Save Car' }).click();
    await expect(page).toHaveURL(/\/cars\/\d+/);
  });
});

test.describe('Roster import (#155)', () => {
  test('imports a CSV and lists failed rows', async ({ page }) => {
    const good = `Playwright Import ${Date.now()}`;
    const csv = `name,den,rank,racertype\n${good},3,wolf,cub\n,3,wolf,cub\n`;
    await loginAs(page, '/racers');
    await page.getByRole('link', { name: 'Import Roster' }).click();
    await expect(page.getByText('name,den,rank,racertype')).toBeVisible();

    await page.getByLabel('Roster CSV file').setInputFiles({
      name: 'roster.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv),
    });
    await page.getByRole('button', { name: 'Import' }).click();

    const result = page.getByTestId('import-result');
    await expect(result).toContainText('Imported 1 racer.');
    await expect(result).toContainText('1 row failed');
    await expect(result).toContainText('Name is required');
  });
});

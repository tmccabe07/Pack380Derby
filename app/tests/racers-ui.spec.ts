import { test, expect } from '@playwright/test';
import { becomeOrganizer } from './helpers';

// These tests run against the suite's real test stack as an organizer.

async function loginAs(page: import('@playwright/test').Page, path: string) {
  await becomeOrganizer(page);
  await page.goto(path);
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
      await page.goto('/racers/create');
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
    await page.getByLabel('Den', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Save Racer' }).click();
    await expect(page).toHaveURL(/\/racers$/);

    await page.goto('/racers/create');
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
    await page.getByLabel('Den', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Save Racer' }).click();
    await expect(page).toHaveURL(/\/racers$/);

    // The racer's card links to their page through "View".
    await page
      .getByText(racerName)
      .locator('xpath=ancestor::*[.//a[normalize-space()="View"]][1]')
      .getByRole('link', { name: 'View' })
      .click();
    await page.getByRole('link', { name: 'Add car' }).click();
    await page.getByLabel('Car Name').fill(`Car ${Date.now()}`);
    // Weight is required: without it the browser stops the save at that field.
    await page.getByRole('button', { name: 'Save Car' }).click();
    await expect(page.getByLabel('Weight')).toBeFocused();
    await expect(page).toHaveURL(/\/add-car$/);
    // Over the 5.00 oz limit (#221): the browser blocks the save.
    await page.getByLabel('Weight').fill('5.01');
    await page.getByRole('button', { name: 'Save Car' }).click();
    await expect(page).toHaveURL(/\/add-car$/);
    await page.getByLabel('Weight').fill('5.0');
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

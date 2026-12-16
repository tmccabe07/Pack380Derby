import { test, expect, Page } from '@playwright/test';

// Regression tests for #115. Assumes the app is running at http://localhost:3001.
// API calls are stubbed so no event data is needed.

async function login(page: Page) {
  await page.goto('http://localhost:3001/cars/registration');
  const password = page.locator('input[type=password]');
  if (await password.isVisible().catch(() => false)) {
    await password.fill(process.env.ORGANIZER_TOKEN ?? '');
    await page.getByRole('button', { name: 'Login' }).click();
  }
}

test.describe('Registration form', () => {
  test('has a single form and Enter in a car field submits the registration', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    let racerPosted = false;
    let carPosted = false;
    await page.route('**/api/racer', async (route) => {
      if (route.request().method() === 'POST') {
        racerPosted = true;
        await route.fulfill({ json: { id: 'r1', name: 'Test Sibling', rank: 'sibling', racerType: 'sibling', den: '' } });
      } else {
        await route.continue();
      }
    });
    await page.route('**/api/car', async (route) => {
      if (route.request().method() === 'POST') {
        carPosted = true;
        await route.fulfill({ json: { id: 'c1' } });
      } else {
        await route.continue();
      }
    });

    await login(page);
    await page.getByLabel('sibling').check();
    await expect(page.locator('form')).toHaveCount(1);

    await page.getByPlaceholder('Enter racer name').fill('Test Sibling');
    await page.getByLabel('Car Name').fill('Speedy');
    await page.getByLabel('Car Name').press('Enter');

    await expect.poll(() => racerPosted && carPosted).toBe(true);
    expect(consoleErrors.filter((e) => /cannot be a descendant of/.test(e))).toEqual([]);
  });

  test('keeps a car name typed while the existing-car lookup is still running', async ({ page }) => {
    const scout = { id: 's1', name: 'Test Scout', rank: 'lion', racerType: 'cub', den: '1' };
    await page.route('**/api/racer/search*', (route) => route.fulfill({ json: [scout] }));
    await page.route('**/api/car?racerId=*', async (route) => {
      await new Promise((r) => setTimeout(r, 1500)); // slow lookup, no car found
      await route.fulfill({ json: [] });
    });

    await login(page);
    await page.getByPlaceholder('Type 2+ characters...').fill('Te');
    await page.getByText('Test Scout').first().click();

    await expect(page.getByText('Looking up existing car...')).toBeVisible();
    await page.getByLabel('Car Name').fill('Speedy');
    await expect(page.getByText('Looking up existing car...')).toBeHidden();
    await expect(page.getByLabel('Car Name')).toHaveValue('Speedy');
  });

  test('loads and labels an existing car for the selected scout', async ({ page }) => {
    const year = new Date().getFullYear();
    const scout = { id: 's1', name: 'Test Scout', rank: 'lion', racerType: 'cub', den: '1' };
    await page.route('**/api/racer/search*', (route) => route.fulfill({ json: [scout] }));
    await page.route('**/api/car?racerId=*', (route) =>
      route.fulfill({ json: [{ id: 'c9', name: 'Old Car', image: '', year, racerId: 's1', weight: '5' }] }),
    );

    await login(page);
    await page.getByPlaceholder('Type 2+ characters...').fill('Te');
    await page.getByText('Test Scout').first().click();

    await expect(page.getByText('Editing existing car')).toBeVisible();
    await expect(page.getByLabel('Car Name')).toHaveValue('Old Car');
  });
});

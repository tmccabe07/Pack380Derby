import { test, expect, Page } from '@playwright/test';

// The app's own alerts; Next.js adds a route announcer with the same role.
const appAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

// Voting Categories (#127): a failed save shows its message next to the form,
// keeps the rest of the page and the typed values, and clears after a
// successful save. The API is mocked so no database is needed.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

async function mockApi(page: Page, state: { failCreate: boolean }) {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  const categories = [{ id: 1, name: 'Best Paint', description: 'Nicest paint job' }];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 4, usableLanes: [1, 2, 3, 4], usableLaneCount: 4, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (path.endsWith('/api/voting/category')) {
      if (req.method() === 'POST') {
        if (state.failCreate) return json({ message: 'Category name is too long.' }, 400);
        const body = req.postDataJSON() as { name: string; description: string };
        categories.push({ id: 2, ...body });
        return json(categories[1], 201);
      }
      return json(categories);
    }
    return json([]);
  });
}

test('a failed save shows the error by the form and keeps typed values', async ({ page }) => {
  const state = { failCreate: true };
  await mockApi(page, state);
  await page.goto(`${APP}/competition`);

  await page.getByPlaceholder('New Category Name').fill('Funniest');
  await page.getByRole('button', { name: 'Update' }).first().click();

  await expect(appAlert(page)).toHaveText('Category name is too long.');
  // The rest of the page and the typed value are still there.
  await expect(page.getByRole('heading', { name: 'Lane Configuration' })).toBeVisible();
  await expect(page.getByPlaceholder('New Category Name')).toHaveValue('Funniest');

  // Retrying successfully clears the error.
  state.failCreate = false;
  await page.getByRole('button', { name: 'Update' }).first().click();
  await expect(appAlert(page)).toHaveCount(0);
  await expect(page.getByText('Funniest')).toBeVisible();
});

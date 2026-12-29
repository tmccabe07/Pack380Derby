import { test, expect, Page } from '@playwright/test';

// The app's own alerts; Next.js adds a route announcer with the same role.
const appAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

// Voting Categories (#128): renaming a category edits it in place so its votes
// are kept, and clearing a name asks before deleting (naming the vote count).
// The API is mocked so no database is needed; the mock records requests.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

async function mockApi(page: Page, requests: string[]) {
  await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  let categories = [
    { id: 1, name: 'Coolest Car', description: '', votes: [{}, {}, {}] },
    { id: 2, name: 'Best Paint', description: '', votes: [] as object[] },
  ];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'organizer' });
    if (path.endsWith('/api/competition/config')) {
      return json({ numLanes: 4, usableLanes: [1, 2, 3, 4], usableLaneCount: 4, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (path.endsWith('/api/voting/category-with-votes')) return json(categories);
    if (path.endsWith('/api/voting/category')) {
      return json(categories.map(({ id, name, description }) => ({ id, name, description })));
    }
    const match = path.match(/\/api\/voting\/category\/(\d+)$/);
    if (match) {
      const id = Number(match[1]);
      requests.push(`${req.method()} ${id}`);
      if (req.method() === 'PATCH') {
        categories = categories.map((c) => (c.id === id ? { ...c, ...req.postDataJSON() } : c));
        return json(categories.find((c) => c.id === id));
      }
      if (req.method() === 'DELETE') {
        categories = categories.filter((c) => c.id !== id);
        return json({});
      }
    }
    return json([]);
  });
}

test('renaming a category that has votes edits it in place', async ({ page }) => {
  const requests: string[] = [];
  await mockApi(page, requests);
  await page.goto(`${APP}/competition`);

  await expect(page.getByTestId('category-help')).toContainText('To delete a category, clear its name');
  await page.getByPlaceholder('Category Name').first().fill('Coolest Car!');
  await page.getByRole('button', { name: 'Update' }).first().click();

  await expect(appAlert(page)).toHaveCount(0);
  await expect(page.getByText('Coolest Car!')).toBeVisible();
  expect(requests).toEqual(['PATCH 1']); // no DELETE, so the votes survive
});

test('clearing a name asks first and says how many votes go with it', async ({ page }) => {
  const requests: string[] = [];
  await mockApi(page, requests);
  await page.goto(`${APP}/competition`);

  const messages: string[] = [];
  page.on('dialog', (dialog) => {
    messages.push(dialog.message());
    return dialog.dismiss();
  });
  await page.getByPlaceholder('Category Name').first().fill('');
  await page.getByRole('button', { name: 'Update' }).first().click();

  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toContain('Coolest Car');
  expect(messages[0]).toContain('3 votes');
  expect(requests).toEqual([]); // cancelled: nothing deleted

  // The page then reloads the list and resets the form. Wait for that, or it
  // can overwrite the next fill and leave nothing to delete.
  await expect(page.getByPlaceholder('Category Name').first()).toHaveValue('Coolest Car');

  // Accepting deletes it.
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByPlaceholder('Category Name').first().fill('');
  await page.getByRole('button', { name: 'Update' }).first().click();
  await expect.poll(() => requests).toEqual(['DELETE 1']);
});

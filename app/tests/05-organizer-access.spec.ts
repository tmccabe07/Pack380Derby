import { test, expect, type Page } from '@playwright/test';
import { API_PORT } from '../playwright.config';

// Checks which controls the app shows for each role. The API is mocked here,
// so these checks do not touch the test database; the server's enforcement of
// the same rules is tested in server/test/auth.e2e-spec.ts.

// Every test starts signed out.
test.use({ storageState: { cookies: [], origins: [] } });

/** Requests the app sends to the API (not the app's own pages). */
const isApiCall = (url: URL) =>
  url.pathname.startsWith('/api/') && url.port === String(API_PORT);

const PASSWORDS: Record<string, string> = {
  'organizer-pw': 'organizer',
  'participant-pw': 'participant',
};

async function mockApi(page: Page) {
  await page.route(isApiCall, async (route) => {
      const auth = route.request().headers()['authorization'] ?? '';
      const role = PASSWORDS[auth.replace(/^Bearer /, '')];
      if (!role) return route.fulfill({ status: 401, json: {} });
      if (new URL(route.request().url()).pathname === '/api/auth/me') {
        return route.fulfill({ json: { role } });
      }
      // Every list the pages load can be empty for these checks.
      return route.fulfill({ json: [] });
  });
}

async function logIn(page: Page, password: string, path = '/racers') {
  await mockApi(page);
  await page.goto(path);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
}

test('a wrong password is rejected', async ({ page }) => {
  await logIn(page, 'guess');
  await expect(page.getByText('Incorrect password')).toBeVisible();
});

// #126: the mocked API returns no racers, so this also checks that login
// works against an empty database.
test('logging in works with no racers', async ({ page }) => {
  await logIn(page, 'participant-pw');
  await expect(page.getByRole('link', { name: /Dashboard/ })).toBeVisible();
});

test('a stopped server shows a connection message', async ({ page }) => {
  await page.route(isApiCall, (route) => route.abort('connectionrefused'));
  await page.goto('/racers');
  await page.locator('input[type=password]').fill('participant-pw');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page.getByText("Can't reach the server")).toBeVisible();
  await expect(page.getByText('Incorrect password')).toHaveCount(0);
});

test('participants do not see organizer controls', async ({ page }) => {
  await logIn(page, 'participant-pw');
  await expect(page.getByRole('link', { name: /Dashboard/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Create Racer/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Competition/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Registration/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Help/ })).toHaveAttribute('href', '/help/voting');
  await expect(page.getByText('ADMIN', { exact: true })).toHaveCount(0);
});

test('the old ?admin=true toggle does nothing', async ({ page }) => {
  await logIn(page, 'participant-pw', '/racers?admin=true');
  await expect(page.getByRole('link', { name: /Dashboard/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Create Racer/ })).toHaveCount(0);
});

test('participants who open the competition page get a message, not the form', async ({
  page,
}) => {
  await logIn(page, 'participant-pw', '/competition?admin=true');
  await expect(page.getByText('Organizer access required.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update' })).toHaveCount(0);
});

test('organizers see organizer controls', async ({ page }) => {
  await logIn(page, 'organizer-pw');
  await expect(page.getByRole('link', { name: /Create Racer/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Competition/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Registration/ })).toBeVisible();
  await page.getByRole('link', { name: /Help/ }).click();
  await page.getByRole('link', { name: 'Scorer', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Scorer');
});

test('the organizer password is not kept after the tab closes', async ({
  page,
}) => {
  await logIn(page, 'organizer-pw');
  await expect(page.getByRole('link', { name: /Competition/ })).toBeVisible();
  const stored = await page.evaluate(() => ({
    session: sessionStorage.getItem('organizer_password'),
    local: localStorage.getItem('shared_password'),
  }));
  expect(stored).toEqual({ session: 'organizer-pw', local: null });
});

test('logging out returns to the login screen', async ({ page }) => {
  await logIn(page, 'organizer-pw');
  await page.getByRole('button', { name: /Log out/ }).click();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
});

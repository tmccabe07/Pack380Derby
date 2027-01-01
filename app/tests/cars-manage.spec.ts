import { test, expect, type Page } from '@playwright/test';
import { API_PORT } from '../playwright.config';

// Every test here signs in through the login screen.
test.use({ storageState: { cookies: [], origins: [] } });

// #152: organizers add, edit and delete cars from /cars; participants see no
// such controls. The API is mocked, so only the app needs to be running
// (the suite's baseURL).
// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';
const PASSWORDS: Record<string, string> = {
  'organizer-pw': 'organizer',
  'participant-pw': 'participant',
};

const racer = { id: 1, name: 'Sam Scout', rank: 'lion', racerType: 'cub', den: '1' };
// The number on the car (#93) differs from the id on purpose: people see 12, URLs use 7.
const car = { id: '7', carNumber: 12, name: 'Speedy', weight: '5.0', year: 2026, racerId: '1', image: '', racer };

async function mockApi(page: Page) {
  let cars = [car];
  await page.route(
    (url) => url.pathname.startsWith('/api/') && url.port === String(API_PORT),
    async (route) => {
      const req = route.request();
      const auth = req.headers()['authorization'] ?? '';
      const role = PASSWORDS[auth.replace(/^Bearer /, '')];
      if (!role) return route.fulfill({ status: 401, json: {} });
      const path = new URL(req.url()).pathname;
      if (path === '/api/auth/me') return route.fulfill({ json: { role } });
      if (path === '/api/car/7' && req.method() === 'DELETE') {
        cars = [];
        return route.fulfill({ status: 200, json: {} });
      }
      if (path === '/api/car/7') return route.fulfill({ json: car });
      if (path === '/api/car') return route.fulfill({ json: cars });
      if (path === '/api/racer/1') return route.fulfill({ json: racer });
      return route.fulfill({ json: [] });
    },
  );
}

async function logIn(page: Page, password: string) {
  await mockApi(page);
  await page.goto(APP + '/cars');
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
}

test.describe('organizer', () => {
  test('can add a car', async ({ page }) => {
    await logIn(page, 'organizer-pw');
    await page.getByRole('button', { name: 'Add car' }).click();
    await expect(page.getByRole('button', { name: 'Close registration' })).toBeVisible();
  });

  test('can edit a car', async ({ page }) => {
    await logIn(page, 'organizer-pw');
    await page.getByRole('link', { name: 'Edit Speedy' }).click();
    await expect(page).toHaveURL(/\/cars\/7\/edit$/);
  });

  test('can delete a car after confirming', async ({ page }) => {
    await logIn(page, 'organizer-pw');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Delete Speedy' }).click();
    await expect(page.getByText('Speedy')).toHaveCount(0);
  });

  test('shows the car number, not the id, and the delete prompt suggests editing', async ({ page }) => {
    await logIn(page, 'organizer-pw');
    await expect(page.getByText('Car #12')).toBeVisible();
    await expect(page.getByText('Car #7')).toHaveCount(0);
    let message = '';
    page.once('dialog', (d) => {
      message = d.message();
      return d.dismiss();
    });
    await page.getByRole('button', { name: 'Delete Speedy' }).click();
    expect(message).toContain('use Edit instead');
    expect(message).toContain('#12');
  });

  test('keeps the car when delete is cancelled', async ({ page }) => {
    await logIn(page, 'organizer-pw');
    page.once('dialog', (d) => d.dismiss());
    await page.getByRole('button', { name: 'Delete Speedy' }).click();
    await expect(page.getByText('Speedy').first()).toBeVisible();
  });
});

test('participant sees no add, edit or delete controls', async ({ page }) => {
  await logIn(page, 'participant-pw');
  await expect(page.getByText('Speedy').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add car' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Edit / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Delete / })).toHaveCount(0);
});

// #111: a saved photo comes from its link, and saving without choosing a new
// one must not send a photo, which would replace or remove it.
test('editing a car keeps its photo', async ({ page }) => {
  await logIn(page, 'organizer-pw');
  const photoUrl = '/api/car/7/photo?v=abc&sig=def';
  let saved: Record<string, unknown> | undefined;
  await page.route(
    (url) => url.pathname === '/api/car/7' && url.port === String(API_PORT),
    (route) => {
      if (route.request().method() === 'PATCH') saved = route.request().postDataJSON();
      return route.fulfill({ json: { ...car, image: undefined, photoUrl } });
    },
  );
  await page.getByRole('link', { name: 'Edit Speedy' }).click();
  await expect(page.getByRole('img', { name: 'Speedy' })).toHaveAttribute('src', new RegExp('/api/car/7/photo\\?v=abc&sig=def$'));
  await page.getByRole('button', { name: 'Save Registration' }).click();
  await expect.poll(() => saved).toBeDefined();
  expect(saved).not.toHaveProperty('image');
  expect(saved).not.toHaveProperty('photoUrl');
});

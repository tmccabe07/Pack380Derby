import { test, expect } from '@playwright/test';
import { API_PORT } from '../playwright.config';

// #111: the slideshow shows each car that has a photo, in car number order.
// The API is mocked, so only the app needs to be running.
const cars = [
  { id: 1, carNumber: 1, name: 'Speedy', photoUrl: '/api/car/1/photo?v=a&sig=b', racer: { id: 1, name: 'Sam Scout' } },
  { id: 2, carNumber: 2, name: 'No Photo', photoUrl: null, racer: { id: 2, name: 'Nia Hill' } },
  { id: 3, carNumber: 3, name: 'Comet', photoUrl: '/api/car/3/photo?v=c&sig=d', racer: { id: 3, name: 'Alex Reed' } },
];

test('shows every car with a photo in turn', async ({ page }) => {
  await page.clock.install();
  await page.route(
    (url) => url.pathname.startsWith('/api/') && url.port === String(API_PORT),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/me') return route.fulfill({ json: { role: 'participant' } });
      return route.fulfill({ json: path === '/api/car/byRacerType/cub' ? cars : [] });
    },
  );
  await page.goto('/display/slideshow');

  await expect(page.getByText('#1 Speedy')).toBeVisible();
  await expect(page.getByText('Sam S.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Speedy' })).toHaveAttribute('src', /\/api\/car\/1\/photo\?v=a&sig=b$/);
  await page.clock.runFor(6000);
  await expect(page.getByText('#3 Comet')).toBeVisible();
  await page.clock.runFor(6000);
  await expect(page.getByText('#1 Speedy')).toBeVisible();
  await expect(page.getByText('No Photo')).toHaveCount(0);
});

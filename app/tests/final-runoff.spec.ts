import { test, expect, Page } from '@playwright/test';

// Final run-offs (#87): the server orders the final using run-offs and sends
// each car's place. The leaderboard shows that place and keeps the server's
// order, so cars still tied share a place. The API is mocked so no database
// is needed.

// Pages load from the suite's baseURL (see playwright.config.ts).
const APP = '';

// Cub final: cars 3 and 4 both scored 300; car 4 won the run-off. Cars 5 and
// 6 are still tied for 5th.
const cubFinal = [
  { carId: 1, weightedTotal: 100, place: 1 },
  { carId: 2, weightedTotal: 200, place: 2 },
  { carId: 4, weightedTotal: 300, place: 3 },
  { carId: 3, weightedTotal: 300, place: 4 },
  { carId: 6, weightedTotal: 500, place: 5 },
  { carId: 5, weightedTotal: 500, place: 5 },
].map((r) => ({ ...r, carName: `Car ${r.carId}`, racerType: 'cub', raceType: 30 }));

// The cub final status. Mocked for the UI only: the notice tests use ties,
// the run-off label tests use runoffHeats for race 9.
const finalStatus = {
  nextStep: 'create-runoff',
  ties: [
    {
      fromPlace: 5,
      toPlace: 6,
      cars: [
        { carId: 6, carNumber: 6, carName: 'Car 6', racerName: 'Racer 6' },
        { carId: 5, carNumber: 5, carName: 'Car 5', racerName: 'Racer 5' },
      ],
    },
  ],
  runoffHeats: [
    { raceId: 9, heatId: 0, fromPlace: 3, toPlace: 4 },
    { raceId: 9, heatId: 1, fromPlace: 5, toPlace: 6 },
  ],
};

// Run-off race 9: heat 1 for cars 3 and 4, heat 2 for cars 5 and 6.
const runoffLanes = [
  [0, 1, 3],
  [0, 2, 4],
  [1, 1, 5],
  [1, 2, 6],
].map(([heatId, lane, carId], i) => ({
  id: 200 + i,
  lane,
  result: null,
  carId,
  heatId,
  raceId: 9,
  raceType: 60,
  racerType: 'cub',
  car: { id: carId, name: `Car ${carId}`, racerId: carId, racer: { name: `Racer ${carId}` } },
}));

async function mockApi(
  page: Page,
  role: 'participant' | 'organizer' = 'participant',
  finalPublished = true,
) {
  if (role === 'organizer') {
    await page.addInitScript(() => window.sessionStorage.setItem('organizer_password', 'test'));
  }
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ json: body });
    if (url.pathname.endsWith('/api/auth/me')) return json({ role });
    // The results page shows only published finals (#97).
    if (url.pathname.endsWith('/api/publication')) {
      return json([{ racerType: 'cub', stage: 30, published: finalPublished }]);
    }
    if (url.pathname.endsWith('/api/race/final-status/cub')) return json(finalStatus);
    if (url.pathname.endsWith('/api/competition/config')) {
      return json({ numLanes: 6, usableLanes: [1, 2, 3, 4, 5, 6], usableLaneCount: 6, semifinalMultiplier: 2, finalMultiplier: 1 });
    }
    if (url.pathname.endsWith('/api/race/round/60')) {
      return json([{ id: 9, raceName: 'final-runoff', raceType: 60, racerType: 'cub', numLanes: 6 }]);
    }
    if (url.pathname.endsWith('/api/race/9/heats')) return json(runoffLanes);
    if (url.pathname.endsWith('/api/race/9')) {
      return json({ id: 9, raceName: 'final-runoff', raceType: 60, racerType: 'cub', numLanes: 6 });
    }
    if (url.pathname.endsWith('/api/results') && url.searchParams.get('include') === '30,cub') {
      return json(cubFinal);
    }
    return json([]);
  });
}

test('final leaderboard shows run-off order and shared places', async ({ page }) => {
  await mockApi(page);
  await page.goto(`${APP}/results`);

  const board = page.locator('div', { has: page.getByRole('heading', { name: 'Cub Final' }) }).last();
  const rows = board.locator('tbody tr');
  await expect(rows).toHaveCount(6);

  const places = await rows.locator('td:first-child').allTextContents();
  expect(places).toEqual(['1', '2', '3', '4', '5', '5']);
  // Car 4 is above car 3 despite the equal score: it won the run-off.
  await expect(rows.nth(2)).toContainText('Car 4');
  await expect(rows.nth(3)).toContainText('Car 3');
  // The equal scores are explained; cars still tied get no note.
  await expect(rows.nth(2)).toContainText('won run-off');
  await expect(rows.nth(3)).toContainText('placed 4th by run-off');
  await expect(rows.nth(4)).not.toContainText('run-off');
});

test('final leaderboard tells organizers a run-off is needed', async ({ page }) => {
  await mockApi(page, 'organizer', false);
  await page.goto(`${APP}/organizer/results`);

  const notice = page.getByTestId('final-runoff-notice').first();
  await expect(notice).toContainText('The cub final has ties. A run-off is needed.');
  await expect(notice).toContainText('Tied for places 5–6: #6 Car 6 (Racer 6), #5 Car 5 (Racer 5)');
  await expect(notice.getByRole('button', { name: 'Create run-off' })).toBeVisible();
});

test('the results page leaves out a final that is not published', async ({ page }) => {
  await mockApi(page, 'participant', false);
  await page.goto(`${APP}/results`);

  await expect(page.getByText('Race results will be posted here once the organizer publishes them.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cub Final' })).toHaveCount(0);
});

test('participants see the run-off notice without the button', async ({ page }) => {
  await mockApi(page);
  await page.goto(`${APP}/results`);

  const notice = page.getByTestId('final-runoff-notice').first();
  await expect(notice).toContainText('A run-off is needed.');
  await expect(notice.getByRole('button')).toHaveCount(0);
});

test('run-off race labels each heat with the places it decides', async ({ page }) => {
  await mockApi(page, 'organizer');
  await page.goto(`${APP}/races/9`);

  const labels = page.getByTestId('heat-label');
  await expect(labels).toHaveCount(2);
  await expect(labels.nth(0)).toHaveText('Run-off for places 3–4');
  await expect(labels.nth(1)).toHaveText('Run-off for places 5–6');
});

test('printed run-off heat sheet shows the places each heat decides', async ({ page }) => {
  await mockApi(page);
  await page.goto(`${APP}/races/9/print`);

  await expect(page.getByRole('heading', { name: 'Heat 1 — Run-off for places 3–4' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Heat 2 — Run-off for places 5–6' })).toBeVisible();
});

test('race page heats are read-only with an Edit heat link for organizers', async ({ page }) => {
  // Scoring happens on the single-heat page (#172).
  await mockApi(page, 'organizer');
  await page.goto(`${APP}/races/9`);

  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save Heat' })).toHaveCount(0);
  const links = page.getByRole('link', { name: 'Edit heat' });
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', '/races/9/heats/0');
  await expect(links.nth(1)).toHaveAttribute('href', '/races/9/heats/1');
});

test('participants do not see Edit heat on the race page', async ({ page }) => {
  await mockApi(page);
  await page.goto(`${APP}/races/9`);

  await expect(page.getByTestId('heat-label')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Edit heat' })).toHaveCount(0);
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
});

test('dashboard shows the final run-off by heat with the places each decides', async ({ page }) => {
  const scored = runoffLanes.map((l) => ({ ...l, result: l.lane }));
  await mockApi(page);
  await page.route('**/api/race/9/heats', (route) => route.fulfill({ json: scored }));
  await page.goto(`${APP}/`);

  const board = page.getByTestId('runoff-leaderboard').first();
  await expect(board.getByRole('heading')).toHaveText('Final Run-off');
  const rows = board.locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('places 3–4');
  await expect(rows.nth(0)).toContainText('Car 3');
  await expect(rows.nth(1)).toContainText('Car 4');
  await expect(rows.nth(2)).toContainText('places 5–6');
  // Siblings and adults have no run-off, so nothing is shown for them.
  await expect(page.getByTestId('runoff-leaderboard')).toHaveCount(1);
  await expect(page.getByTestId('division-card-sibling')).toContainText('No results yet.');
});

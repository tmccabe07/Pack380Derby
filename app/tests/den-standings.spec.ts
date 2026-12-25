import { test, expect, Page } from '@playwright/test';

// Den and rank standings (#108). The API is mocked so no database is needed.

const standings = (finalIncluded: boolean) => ({
  dens: [
    { key: '5', name: 'Den 5', place: 1, score: 4.5, racers: 4, registered: 6, rank: 'Wolf' },
    { key: '2', name: 'Den 2', place: 2, score: 9, racers: 1, registered: 1, rank: 'Lion' },
  ],
  ranks: [{ key: 'wolf', name: 'Wolf', place: 1, score: 5.2, racers: 5, registered: 7, rank: 'Wolf' }],
  semifinalIncluded: finalIncluded,
  finalIncluded,
});

async function mockApi(page: Page, finalPublished: boolean) {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path.endsWith('/api/auth/me')) return json({ role: 'participant' });
    if (path.endsWith('/api/publication')) {
      return json([{ racerType: 'cub', stage: 30, published: finalPublished }]);
    }
    if (path.endsWith('/api/results/dens')) return json(standings(finalPublished));
    return json([]);
  });
}

test('dashboard shows provisional den and rank standings', async ({ page }) => {
  await mockApi(page, false);
  await page.goto('/');

  const section = page.getByTestId('team-standings');
  await expect(section.getByRole('heading', { level: 2 })).toHaveText('Provisional Cub den and rank standings');
  await expect(section).toContainText('Based on preliminaries');
  await expect(page.getByTestId('team-standings-den').locator('tbody tr').first()).toContainText('Den 5');
  await expect(page.getByTestId('team-standings-den').locator('tbody tr').first()).toContainText('Wolf');
  await expect(page.getByTestId('team-standings-den').locator('tbody tr').first()).toContainText('4 of 6');
  await expect(page.getByTestId('team-standings-rank')).toContainText('Wolf');
});

test('results page shows final den standings only once the cub final is published', async ({ page }) => {
  await mockApi(page, false);
  await page.goto('/results');
  await expect(page.getByText('Race results will be posted here once the organizer publishes them.')).toBeVisible();
  await expect(page.getByTestId('team-standings')).toHaveCount(0);

  await page.unroute('**/api/**');
  await mockApi(page, true);
  await page.reload();
  await expect(page.getByTestId('team-standings').getByRole('heading', { level: 2 }))
    .toHaveText('Cub den and rank standings');
});

import { test, expect, type Page } from '@playwright/test';
import { becomeOrganizer, createRace, readHeat, scoreHeatInLaneOrder, type LaneEntry } from './helpers';

/**
 * One cub division run from preliminary to final on a six-lane track.
 *
 * The seed has exactly 12 cub cars, so the preliminary is two full heats.
 * Every heat is scored in lane order (lowest lane wins). With the current
 * rules that means: the top three of each preliminary heat reach the
 * semifinal, all six semifinalists reach the final, and no dead heat is needed.
 */
test.describe.configure({ mode: 'serial' });

let page: Page;
let prelimId: string;
let semifinalId: string;
let finalId: string;
let prelimHeats: LaneEntry[][] = [];
let finalHeat: LaneEntry[] = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  // The whole journey is run by an organizer.
  await becomeOrganizer(page);
});
test.afterAll(async () => {
  await page.close();
});

test('organizer creates the preliminary round', async () => {
  prelimId = await createRace(page, 'preliminary', 'cub');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cub Preliminary');

  const heats = [await readHeat(page, 0), await readHeat(page, 1)];
  expect(heats[0]).toHaveLength(6);
  expect(heats[1]).toHaveLength(6);
  expect(heats[0].map(e => e.lane)).toEqual([1, 2, 3, 4, 5, 6]);

  // Every cub car is drawn exactly once.
  const names = heats.flat().map(e => e.carName);
  expect(new Set(names).size).toBe(12);
  expect(names.every(n => n.startsWith('Cub Car '))).toBe(true);
});

test('scorer cannot save duplicate places', async () => {
  await page.goto(`/races/${prelimId}/heats/0`);
  for (const lane of [1, 2, 3, 4, 5, 6]) {
    await page.getByTestId(`place-heat-0-lane-${lane}`).fill('1');
  }
  await expect(page.getByText('Duplicate place').first()).toBeVisible();
  // Save refuses and says why; nothing is stored.
  await page.getByTestId('save-heat-0').click();
  await expect(page.getByText('Not saved. Fix the places marked in red.')).toBeVisible();
  await expect(page.getByTestId('heat-status-0')).toHaveText('Upcoming');
});

test('scorer cannot enter a place outside the heat', async () => {
  await page.getByTestId('place-heat-0-lane-1').fill('7');
  await expect(page.getByText('Place must be 1-6').first()).toBeVisible();
});

test('scorer records both preliminary heats', async ({ browser }) => {
  // A family's screen, open while the scorer works, updates by itself (#89).
  const viewer = await browser.newPage();
  await viewer.goto('/');
  await expect(viewer.getByTestId('division-card-cub').getByText('No results yet.')).toBeVisible();
  const first = await scoreHeatInLaneOrder(page, prelimId, 0);
  await expect(viewer.getByTestId('leaderboard-10-cub').getByTestId('provisional'))
    .toHaveText('Provisional: 1 of 2 heats run', { timeout: 5000 });
  await viewer.close();
  prelimHeats = [first, await scoreHeatInLaneOrder(page, prelimId, 1)];

  // The race page shows the stored results.
  await page.goto(`/races/${prelimId}`);
  await expect(page.getByTestId('heat-status-0')).toHaveText('Completed');
  await expect(page.getByTestId('heat-status-1')).toHaveText('Completed');
  // The race page shows places as text.
  await expect(page.getByTestId('heat-1-lane-3').locator('td').nth(1)).toHaveText('3');
});

test('preliminary leaderboard ranks all twelve cars by place', async () => {
  await page.goto('/');
  const board = page.getByTestId('leaderboard-10-cub');
  await expect(board.locator('tbody tr')).toHaveCount(12);
  // Two heat winners share the best score, shown as place x 100.
  await expect(board.locator('tbody tr').nth(0)).toContainText('100');
  await expect(board.locator('tbody tr').nth(1)).toContainText('100');
  await expect(board.locator('tbody tr').nth(11)).toContainText('600');
  // Stages not yet raced are left out of the division card (#202).
  await expect(page.getByTestId('leaderboard-20-cub')).toHaveCount(0);
  await expect(page.getByTestId('division-card-cub').getByText('No results yet.')).toBeHidden();
});

test('top three of each heat advance to the semifinal', async () => {
  semifinalId = await createRace(page, 'semifinal', 'cub');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cub Semifinal');

  const semifinal = await readHeat(page, 0);
  const expected = prelimHeats.flatMap(heat => heat.slice(0, 3).map(e => e.carName)).sort();
  expect(semifinal.map(e => e.carName).sort()).toEqual(expected);

  await scoreHeatInLaneOrder(page, semifinalId, 0);
});

test('all six semifinalists race the final', async () => {
  finalId = await createRace(page, 'final', 'cub');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cub Final');
  expect(Number(finalId)).toBeGreaterThan(Number(semifinalId));

  const final = await readHeat(page, 0);
  expect(final).toHaveLength(6);
  finalHeat = await scoreHeatInLaneOrder(page, finalId, 0);
});

test('results stay hidden until the organizer publishes the final', async () => {
  await page.goto('/results');
  await expect(page.getByText('Race results will be posted here once the organizer publishes them.')).toBeVisible();

  await page.goto('/organizer/results');
  const publish = page.getByTestId('publish-cub-30');
  await publish.getByRole('button', { name: /^Publish / }).click();
  await expect(publish.getByText('Published: families can see this')).toBeVisible();
});

test('results page shows the final standings in finishing order', async () => {
  await page.goto('/results');
  const board = page.getByTestId('leaderboard-30-cub');
  const rows = board.locator('tbody tr');
  await expect(rows).toHaveCount(6);
  for (const [index, entry] of finalHeat.entries()) {
    await expect(rows.nth(index)).toContainText(entry.carName);
    await expect(rows.nth(index)).toContainText(String((index + 1) * 100));
  }
});

test('races page lists each round as completed', async () => {
  await page.goto('/races');
  await expect(page.getByRole('heading', { name: 'Preliminary (1)', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Semifinal (1)', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Final (1)', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Completed', exact: true })).toHaveCount(4);
});

test('print sheet is available for a race', async () => {
  await page.goto(`/races/${prelimId}`);
  await page.getByRole('link', { name: 'Print Heat Sheets' }).click();
  await page.waitForURL(new RegExp(`/races/${prelimId}/print`));
  await expect(page.getByText('Cub Car').first()).toBeVisible();
});

test('a racer who picks themselves sees their car and heats on the dashboard', async () => {
  const winner = finalHeat[0].carName; // e.g. "Cub Car Delta" belongs to "Scout Delta"
  const runnerUp = finalHeat[1].carName;
  const details = page.getByTestId('racer-details');
  const pick = async (carName: string) => {
    const scout = carName.replace('Cub Car', 'Scout');
    await page.getByPlaceholder('Type 2+ characters...').fill(scout);
    await page.getByRole('listitem').filter({ hasText: scout }).first().click();
  };
  await page.goto('/');
  await pick(winner);
  await expect(details.getByText(winner).first()).toBeVisible();

  // Switching racers updates the details without a reload.
  await page.getByRole('button', { name: 'Change Racer' }).click();
  await expect(details).toHaveCount(0);
  await pick(runnerUp);
  await expect(details.getByText(runnerUp).first()).toBeVisible();
  await expect(details.getByText(winner)).toHaveCount(0);
  await page.getByRole('button', { name: 'Change Racer' }).click();
});

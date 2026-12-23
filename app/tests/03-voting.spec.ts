import { test, expect, type Page } from '@playwright/test';
import { becomeOrganizer, chooseRacer } from './helpers';

test.describe.configure({ mode: 'serial' });

// Seeded cars are numbered in order (#93): car #3 is Cub Car Charlie, #5 Cub Car Echo, #7 Cub Car Golf.

/** A row of the organizer's tally: a car number and name, and its vote count. */
const tallyRow = (page: Page, carNumber: number, carName: string, votes: number) =>
  page.getByRole('row', { name: new RegExp(`^#${carNumber} ${carName}\\s+${votes}$`) });

async function openTally(page: Page) {
  await becomeOrganizer(page); // vote totals are organizer only
  await page.goto('/voting/results');
  await expect(page.getByRole('heading', { name: 'Voting Results' })).toBeVisible();
}

test('voting asks who is voting first', async ({ page }) => {
  await page.goto('/voting');
  await expect(page.getByText('Choose your name above before voting.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose Racer' })).toBeVisible();
});

test('a voter picks one car in each category', async ({ page }) => {
  await page.goto('/voting');
  await chooseRacer(page, 'Scout Alpha');
  await expect(page.getByRole('heading', { name: 'Vote for...' })).toBeVisible();

  // Every division's cars are candidates (#199): 12 cub, 3 sibling and 3 adult seeded cars.
  await expect(page.getByRole('button', { name: /^Car #\d+$/ })).toHaveCount(18);
  await expect(page.getByRole('button', { name: 'Car #13', exact: true })).toBeVisible(); // a sibling car
  await expect(page.getByRole('button', { name: 'Car #16', exact: true })).toBeVisible(); // an adult car

  const submit = page.getByRole('button', { name: 'Submit Vote' });
  await expect(submit).toBeDisabled();

  await page.getByRole('button', { name: 'Car #3', exact: true }).click();
  await expect(submit).toBeDisabled(); // one category still open
  await page.getByRole('button', { name: /^Best Paint Job/ }).click();
  await page.getByRole('button', { name: 'Car #5', exact: true }).click();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText(/Thank you for voting, Scout Alpha!/)).toBeVisible();
});

test('the organizer tally shows one vote for each chosen car', async ({ page }) => {
  await openTally(page);
  await expect(tallyRow(page, 3, 'Cub Car Charlie', 1)).toBeVisible();
  await expect(tallyRow(page, 5, 'Cub Car Echo', 1)).toBeVisible();
});

test('voting again replaces the earlier vote', async ({ page }) => {
  await page.goto('/voting');
  await chooseRacer(page, 'Scout Alpha');
  // Earlier choices are shown as picked.
  await expect(page.getByRole('button', { name: /^Most Creative.*Car picked/ })).toBeVisible();

  await page.getByRole('button', { name: 'Car #7', exact: true }).click();
  await page.getByRole('button', { name: 'Change Vote' }).click();
  await expect(page.getByText(/Thank you for voting, Scout Alpha!/)).toBeVisible();

  await openTally(page);
  await expect(tallyRow(page, 7, 'Cub Car Golf', 1)).toBeVisible();
  await expect(page.getByRole('row', { name: /^#3 Cub Car Charlie/ })).toHaveCount(0);
});

test('a second voter adds to the tally', async ({ page }) => {
  await page.goto('/voting');
  await chooseRacer(page, 'Scout Bravo');
  await page.getByRole('button', { name: 'Car #7', exact: true }).click();
  await page.getByRole('button', { name: /^Best Paint Job/ }).click();
  await page.getByRole('button', { name: 'Car #5', exact: true }).click();
  await page.getByRole('button', { name: 'Submit Vote' }).click();
  await expect(page.getByText(/Thank you for voting, Scout Bravo!/)).toBeVisible();

  await openTally(page);
  await expect(tallyRow(page, 7, 'Cub Car Golf', 2)).toBeVisible();
  await expect(tallyRow(page, 5, 'Cub Car Echo', 2)).toBeVisible();
});

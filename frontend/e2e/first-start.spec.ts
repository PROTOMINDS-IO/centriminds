import { expect, PASSWORD, SIGNED_OUT, test } from './app';

// The one visit that nobody can repeat: the app has no account yet. It runs
// ahead of all other tests, and with the page's animations.
test.use({ storageState: SIGNED_OUT, contextOptions: { reducedMotion: 'no-preference' } });

test('the first visitor sets the app up and looks at the sample data', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Set up CentriMinds' })).toBeVisible();

  await page.getByLabel('Name').fill('Robin First');
  await page.getByLabel('Email').fill('first@example.com');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByLabel('Confirm password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('at least');

  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Start with a measurement' })).toBeVisible();
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('listitem').first()).toContainText('Good');

  await page.getByRole('link', { name: 'Sample D-500 · loose frame' }).click();
  await expect(page.getByRole('heading', { name: 'What stands out' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Waterfall diagram/ })).toBeVisible();
});

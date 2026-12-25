import { expect, PASSWORD, SIGNED_OUT, signUp, test } from './app';

// Its settings and its password change, so this account is not shared.
test.use({ storageState: SIGNED_OUT });

test('language, theme and a new password stay with the account', async ({ page }) => {
  const email = await signUp(page);
  await page.goto('/settings');
  await page.getByRole('main').getByText('Deutsch', { exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
  await page.getByRole('main').getByText('Hell', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.getByLabel('Aktuelles Passwort').fill(PASSWORD);
  await page.getByLabel('Neues Passwort', { exact: true }).fill('ein ganz neues Passwort');
  await page.getByLabel('Neues Passwort bestätigen').fill('ein ganz neues Passwort');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByText(/^Ihr Passwort wurde geändert/)).toBeVisible();

  await page.getByRole('button', { name: /Kontomenü/ }).click();
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();

  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Passwort').fill('ein ganz neues Passwort');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Messungen' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a page asked for before signing in opens afterwards', async ({ page }) => {
  const email = await signUp(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto('/machines');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Machines' })).toBeVisible();
});

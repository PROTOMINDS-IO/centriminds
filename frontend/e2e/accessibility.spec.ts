import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, openSample, runUp, SIGNED_OUT, test } from './app';

/** What the checker finds, one line for each element. */
async function problems(page: Page) {
  // A colour measured while something fades in is not the one people read.
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map(({ finished }) => finished));
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.flatMap(({ help, nodes }) =>
    nodes.map(({ target, any, all, none }) => {
      const reasons = [...any, ...all, ...none].map(({ message }) => message);
      return `${help}: ${target.join(' ')} (${reasons.join('; ')})`;
    }),
  );
}

for (const theme of ['Dark', 'Light'] as const) {
  const html = (page: Page) => page.locator('html');

  test.describe(`in the ${theme.toLowerCase()} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/settings');
      await page.getByRole('main').getByText(theme, { exact: true }).click();
      await expect(html(page)).toHaveAttribute('data-theme', theme.toLowerCase());
    });

    test('the pages can be used with assistive software', async ({ page }) => {
      expect(await problems(page), 'settings').toEqual([]);

      await page.goto('/');
      await expect(page.getByRole('link', { name: /^Sample D-500/ })).toHaveCount(3);
      expect(await problems(page), 'measurements').toEqual([]);

      await page.goto('/upload');
      await page.getByLabel(/^Drop measurements here/).setInputFiles(runUp('Pump.csv'));
      await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Pump');
      expect(await problems(page), 'upload').toEqual([]);

      await page.goto('/machines');
      await page.getByRole('button', { name: 'New profile' }).click();
      await expect(page.getByRole('button', { name: /^Decanter, two-stage/ })).toBeVisible();
      expect(await problems(page), 'machines').toEqual([]);

      await page.getByRole('link', { name: 'Sample decanter D-500' }).click();
      await expect(page.getByLabel('Speed formula of Bowl')).toBeVisible();
      expect(await problems(page), 'machine profile').toEqual([]);
    });

    test('a measurement can be, with its history and its report', async ({ page, isMobile }) => {
      await openSample(page, 'loose frame');
      for (const [name, content] of [
        ['Condition', page.getByRole('heading', { name: 'What stands out' })],
        ['Sources', page.getByText('Bowl + Scroll').first()],
        ['Machine', page.getByRole('link', { name: 'Its measurements over time' })],
      ] as const) {
        const tab = page.getByRole('tab', { name: new RegExp(`^${name}`) });
        // The condition shows from the start, except on a phone.
        if (name !== 'Condition' || isMobile) await tab.click();
        await expect(content).toBeVisible();
        expect(await problems(page), name).toEqual([]);
      }

      await page.getByRole('link', { name: 'Its measurements over time' }).click();
      await expect(page.getByText(/^At operating speed the vibration/)).toBeVisible();
      expect(await problems(page), 'history').toEqual([]);
      await page.goBack();

      await page.getByRole('button', { name: 'Export' }).click();
      expect(await problems(page), 'export menu').toEqual([]);
      await page.getByRole('link', { name: /^Report/ }).click();
      await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeEnabled();
      expect(await problems(page), 'report').toEqual([]);
    });
  });

  test.describe(`signed out, in the ${theme.toLowerCase()} theme`, () => {
    test.use({ storageState: SIGNED_OUT });

    test('the sign-in and the sign-up page can be', async ({ page }) => {
      for (const path of ['/login', '/register']) {
        await page.goto(path);
        await page.getByRole('button', { name: theme }).click();
        await expect(html(page)).toHaveAttribute('data-theme', theme.toLowerCase());
        expect(await problems(page), path).toEqual([]);
      }
    });
  });
}

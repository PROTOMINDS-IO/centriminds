import { expect, openSample, test } from './app';

test('without WebGL a measurement opens with a flat map', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      if (String(args[0]).startsWith('webgl')) return null;
      return Reflect.apply(original, this, args);
    } as typeof original;
  });
  await openSample(page, 'loose frame');
  await expect(page.getByText(/^This browser cannot draw the 3D view/)).toBeVisible();
  await expect(page.getByRole('img', { name: 'Spectra over speed' })).toBeVisible();

  await page.getByRole('button', { name: 'Spectrum at one speed' }).click();
  await expect(page.getByRole('img', { name: 'Spectrum at 3,200 rpm' })).toBeVisible();
  await page.getByRole('slider', { name: 'Speed' }).press('Home');
  await expect(page.getByRole('img', { name: 'Spectrum at 400 rpm' })).toBeVisible();
});

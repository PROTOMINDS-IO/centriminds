import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { expect, openSample, runUp, test } from './app';

const view = (page: Page) => page.getByRole('img', { name: /^Waterfall diagram/ });

/** How many colours a picture has: a handful when only the walls and axes are
 *  drawn, hundreds with the surface between them. */
async function coloursIn(page: Page, png: Buffer): Promise<number> {
  const blank = await page.context().newPage();
  const colours = await blank.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data: bytes } = context.getImageData(0, 0, canvas.width, canvas.height);
    return new Set(new Uint32Array(bytes.buffer)).size;
  }, png.toString('base64'));
  await blank.close();
  return colours;
}

/** Under the value at the pointer: "120.50 Hz · 2,306 rpm". */
const reading = (page: Page) => page.getByText(/^[\d.]+\sHz · [\d,]+\srpm$/);

/** Moves the pointer over the view until it is on the surface. */
async function pointAtSurface(page: Page) {
  const box = (await view(page).boundingBox())!;
  for (const [x, y] of [
    [0.6, 0.6],
    [0.55, 0.65],
    [0.65, 0.55],
    [0.5, 0.6],
  ]) {
    await page.mouse.move(box.x + x * box.width, box.y + y * box.height);
    const read = reading(page).waitFor({ timeout: 3_000 });
    if (await read.then(() => true).catch(() => false)) return;
  }
  throw new Error('no point of the surface found');
}

test('draws the spectra, reads values off them and turns', async ({ page, isMobile }) => {
  test.skip(isMobile, 'done with a mouse');
  await openSample(page, 'loose frame');
  await expect(page.getByRole('figure', { name: /^Colour scale/ })).toBeVisible();
  const before = await view(page).screenshot();
  expect(await coloursIn(page, before)).toBeGreaterThan(500);

  await pointAtSurface(page);
  await page.mouse.down();
  await page.mouse.move(500, 300, { steps: 5 });
  await page.mouse.up();
  const turned = await view(page).screenshot();
  expect(turned).not.toEqual(before);

  await page.getByRole('button', { name: 'Show all up to 400 Hz' }).click();
  await expect(page.getByRole('button', { name: 'Show only up to 250 Hz' })).toBeVisible();
  await page.getByRole('button', { name: 'Top' }).click();
  await expect.poll(() => view(page).screenshot()).not.toEqual(turned);
});

test('a tap reads a value on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'done with a finger');
  await openSample(page, 'loose frame');
  expect(await coloursIn(page, await view(page).screenshot())).toBeGreaterThan(500);
  const box = (await view(page).boundingBox())!;
  await page.touchscreen.tap(box.x + 0.5 * box.width, box.y + 0.7 * box.height);
  await expect(reading(page)).toBeVisible();
});

test('a note stays where it was put, and goes into the picture', async ({ page, isMobile }) => {
  test.skip(isMobile, 'done with a mouse');
  await page.goto('/upload');
  await page.getByLabel(/^Drop measurements here/).setInputFiles(runUp('Pump.csv'));
  await page.getByRole('button', { name: 'Upload and analyse' }).click();
  await expect(view(page)).toBeVisible();

  await page.getByRole('button', { name: 'Display' }).click();
  await page.getByRole('tab', { name: 'Annotations' }).click();
  await page.getByRole('button', { name: 'Add annotation' }).click();
  await page.getByLabel('Type').selectOption('Note');
  await page.getByRole('button', { name: 'Pick on the view' }).click();
  await pointAtSurface(page);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Pick on the view' })).toBeVisible();
  await page.getByLabel('Label').fill('Listen here');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Edit Listen here' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Display' }).click();
  await page.getByRole('tab', { name: 'Annotations' }).click();
  await expect(page.getByRole('button', { name: 'Edit Listen here' })).toBeVisible();

  await page.getByRole('button', { name: 'Export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Image of the view/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^Pump.*\.png$/);
  expect(await coloursIn(page, await readFile(await (await download).path()))).toBeGreaterThan(500);
});

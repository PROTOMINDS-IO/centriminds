import { readFile } from 'node:fs/promises';

import { expect, test } from './app';

test('a machine is made from a template, checked and passed on as a file', async ({
  page,
}, testInfo) => {
  await page.goto('/machines');
  await page.getByRole('button', { name: 'New profile' }).click();
  await page.getByRole('button', { name: /^Decanter, two-stage Cyclo gearbox/ }).click();

  await page.getByLabel('Name', { exact: true }).fill('Decanter 7');
  await page.getByLabel('Speed formula of Main motor').fill('n * D_machine / D_moto');
  await expect(page.getByText(/The profile cannot be saved yet/)).toBeVisible();
  await page.getByLabel('Speed formula of Main motor').fill('n * D_machine / D_motor');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export as JSON' }).click();
  const file = testInfo.outputPath('decanter-7.json');
  await (await download).saveAs(file);
  expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ name: 'Decanter 7' });

  await page.getByRole('button', { name: 'Delete profile' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Machines' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Decanter 7' })).toBeHidden();

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import…' }).click();
  await (await chooser).setFiles(file);
  await expect(page.getByText('1 profile imported')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Decanter 7' }).first()).toBeVisible();
});

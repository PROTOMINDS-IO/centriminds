import { expect, openSample, runUp, test } from './app';

test('a measurement opens with its rating and what stands out', async ({ page, isMobile }) => {
  await openSample(page, 'loose frame');
  const rating = page.getByRole('tab', { name: /^Condition: 4\.27\smm\/s Good$/ });
  const findings = page.getByRole('heading', { name: 'What stands out' });
  await expect(rating).toBeVisible();
  // A phone leaves the screen to the diagram until the tab is tapped.
  if (isMobile) await rating.click();
  await expect(findings).toBeVisible();
  await expect(page.getByText(/^Needs attention: The highest vibration/)).toBeVisible();

  // The tab folds the panel away and brings it back.
  await rating.click();
  await expect(findings).toBeHidden();
  await rating.click();
  await expect(findings).toBeVisible();
});

test('a measurement is rated by the limits of its machine', async ({ page, isMobile }) => {
  await page.goto('/upload');
  await page.getByLabel(/^Drop measurements here/).setInputFiles(runUp('Blower.csv', 3));
  await page.getByRole('button', { name: 'Upload and analyse' }).click();
  const rating = (zone: string) =>
    page.getByRole('tab', { name: new RegExp(`^Condition: [\\d.]+\\smm/s ${zone}$`) });
  await expect(rating('Good')).toBeVisible();
  if (isMobile) await rating('Good').click();

  // Until there are any, the general ones count, as the fields say.
  const general = await page.getByRole('definition').allTextContents();
  await page.getByRole('button', { name: 'Enter this machine’s own' }).click();
  const limits = page.getByRole('group', { name: 'Vibration limits' });
  const fields = await limits.getByRole('spinbutton').all();
  expect(await Promise.all(fields.map((f) => f.getAttribute('placeholder')))).toEqual(general);

  await limits.getByLabel('Alarm').fill('2');
  await limits.getByLabel('Shutdown').fill('4');
  await page.keyboard.press('Enter');
  await expect(rating('Alarm')).toBeVisible();
  await rating('Alarm').click();
  await expect(page.getByText('Limits entered for this measurement.')).toBeVisible();
  await expect(page.getByRole('definition')).toHaveText(['1', '2', '4']);

  await page.goto('/');
  await page.getByRole('button', { name: 'Delete Blower' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Blower' })).toBeHidden();
});

test('the spectra come out as a table that can be uploaded again', async ({ page }, testInfo) => {
  await openSample(page, 'after six months');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Spectra as a CSV table/ }).click();
  const file = testInfo.outputPath((await download).suggestedFilename());
  await (await download).saveAs(file);

  await page.goto('/upload');
  await page.getByLabel(/^Drop measurements here/).setInputFiles(file);
  await page.getByLabel('Name', { exact: true }).fill('The same again');
  await page.getByRole('button', { name: 'Upload and analyse' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The same again');
  await expect(page.getByRole('tab', { name: /^Condition: 8\.69\smm\/s Usable$/ })).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Delete The same again' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('link', { name: 'The same again' })).toBeHidden();
});

test('several files at once, and why one of them cannot be read', async ({ page }) => {
  await page.goto('/upload');
  await page
    .getByLabel(/^Drop measurements here/)
    .setInputFiles([
      runUp('Pump 1.csv'),
      { name: 'Pump 2.csv', mimeType: 'text/csv', buffer: Buffer.from('rpm;10;20\n500;0.1;much') },
    ]);
  await page.getByRole('button', { name: 'Upload and analyse 2' }).click();
  const row = (name: string) => page.getByRole('listitem').filter({ hasText: name });
  await expect(row('Pump 2.csv')).toContainText('Row 2, column 3 is not a number: “much”.');
  await row('Pump 1.csv').getByRole('link', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pump 1');

  // A name given here is there after a new start.
  await page.getByRole('button', { name: 'Pump 1' }).click();
  await page.getByRole('textbox', { name: 'Name of the measurement' }).fill('Pump in hall 3');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Pump in hall 3' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pump in hall 3');

  await page.goto('/');
  await page.getByRole('button', { name: 'Delete Pump in hall 3' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('removed for good');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('link', { name: 'Pump in hall 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete Pump in hall 3' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Pump in hall 3' })).toBeHidden();
});

test('the list finds measurements by name and by condition', async ({ page }) => {
  await page.goto('/');
  const names = page.getByRole('listitem').getByRole('link', { name: /^Sample D-500/ });
  await expect(names).toHaveCount(3);
  await page.getByLabel('Sort').selectOption('Highest vibration');
  await expect(names.first()).toHaveText('Sample D-500 · after six months');
  await page.getByLabel('Search measurements').fill('frame');
  await expect(names).toHaveText(['Sample D-500 · loose frame']);
  await page.getByLabel('Search measurements').fill('nothing like it');
  await expect(page.getByText('No measurement matches those filters.')).toBeVisible();
});

test('a machine’s measurements side by side', async ({ page }) => {
  await openSample(page, 'loose frame');
  await page.getByRole('tab', { name: 'Machine' }).click();
  await page.getByRole('link', { name: 'Its measurements over time' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample decanter D-500');
  const changes = page
    .getByRole('listitem')
    .filter({ hasText: /^\W*(?:[\w ]+: )?At operating speed/ });
  await expect(changes).toContainText('fallen by 51%');
  await page
    .getByLabel('Compared with')
    .selectOption({ label: '3 Mar 2026 · Sample D-500 · commissioning' });
  await expect(changes).toContainText('risen by 14%');
  await expect(page.getByRole('row', { name: /^Bowl \+ Scroll 1×/ })).toBeVisible();
});

test('the report is there to print, on two or three pages', async ({ page, browserName }) => {
  await openSample(page, 'loose frame');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('link', { name: /^Report/ }).click();
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeEnabled();
  for (const name of ['Rating', 'What stands out', 'Vibration over speed', 'Strongest lines']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  // On a phone the sentences fit the screen; only the charts are wider.
  const sheet = await page.getByRole('article').boundingBox();
  expect(sheet!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (browserName !== 'chromium') return; // Only Chrome prints without a window.
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
  const pages = pdf.match(/\/Type \/Page\b/g) ?? [];
  expect(pages.length).toBeGreaterThanOrEqual(2);
  expect(pages.length).toBeLessThanOrEqual(3);
});

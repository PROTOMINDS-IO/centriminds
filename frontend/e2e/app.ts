// What the browser tests share: an account with the sample data in it, a
// measurement to upload, and the rule that no page may report an error.
import { expect, test as base, type Page } from '@playwright/test';

export { expect };

export const PASSWORD = 'correct horse battery';

/** For a test that starts without an account. */
export const SIGNED_OUT = { cookies: [], origins: [] };

/** Creates an account on the sign-up page and returns its address. */
export async function signUp(page: Page): Promise<string> {
  const email = `test-${crypto.randomUUID()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Name').fill('Robin Test');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Measurements' })).toBeVisible();
  return email;
}

const EXPECTED = [
  // The server's refusals: the page says what is wrong, and that is tested.
  'Failed to load resource',
  // A header that counts over HTTPS only.
  'The Cross-Origin-Opener-Policy header has been ignored',
];

type Session = Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>;

export const test = base.extend<object, { session: Session }>({
  /** One account for each of the processes that run tests, with the sample
   *  data. A test that changes a measurement uploads its own. */
  session: [
    async ({ browser }, provide, { project }) => {
      const context = await browser.newContext(project.use);
      const page = await context.newPage();
      await signUp(page);
      await page.getByRole('button', { name: 'Load sample data' }).click();
      await expect(page.getByRole('listitem')).toHaveCount(3);
      await provide(await context.storageState());
      await context.close();
    },
    { scope: 'worker' },
  ],
  storageState: ({ session }, provide) => provide(session),

  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
    page.on('console', (message) => {
      const text = message.text();
      if (message.type() === 'error' && !EXPECTED.some((start) => text.startsWith(start))) {
        errors.push(text);
      }
    });
    await provide(page);
    expect(errors, 'errors in the browser’s console').toEqual([]);
  },
});

/** Opens one of the sample measurements. */
export async function openSample(
  page: Page,
  name: 'commissioning' | 'after six months' | 'loose frame',
) {
  await page.goto('/');
  await page.getByRole('link', { name: `Sample D-500 · ${name}` }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Sample D-500 · ${name}`);
}

/** A run-up from 400 to 3000 rpm as a CSV table: a rotor with its unbalance,
 *  `peak` mm/s high at the top speed. */
export function runUp(name: string, peak = 4) {
  const frequencies = Array.from({ length: 401 }, (_, i) => i / 2);
  const speeds = Array.from({ length: 27 }, (_, i) => 400 + 100 * i);
  const rows = speeds.map((rpm) => [
    rpm,
    ...frequencies.map((frequency) => {
      const apart = (frequency - rpm / 60) / 0.5;
      return (0.002 + peak * (rpm / 3000) ** 2 * Math.exp(-(apart ** 2))).toFixed(4);
    }),
  ]);
  const table = [['rpm', ...frequencies], ...rows].map((row) => row.join(';')).join('\n');
  return { name, mimeType: 'text/csv', buffer: Buffer.from(table) };
}

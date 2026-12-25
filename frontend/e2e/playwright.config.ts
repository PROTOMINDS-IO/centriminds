// The browser tests: the app as it ships, used the way people use it, in the
// browsers they have. `make check-browsers` starts all of it in containers
// (compose.yml); CONTRIBUTING.md says how to run single tests while writing
// them.
import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);

const chrome = {
  ...devices['Desktop Chrome'],
  // Chrome draws WebGL without a graphics card only when it is told to.
  launchOptions: { args: ['--enable-unsafe-swiftshader'] },
};

const others = { testIgnore: 'first-start.spec.ts', dependencies: ['first start'] };

export default defineConfig({
  outputDir: '../test-results',
  fullyParallel: true,
  // Every page draws the 3D view without a graphics card.
  workers: ci ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    locale: 'en-GB',
    timezoneId: 'Europe/Berlin',
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'first start', testMatch: 'first-start.spec.ts', use: chrome },
    { name: 'Chrome', ...others, use: chrome },
    // Playwright's Firefox has no WebGL without a graphics card, so there a
    // measurement opens with the flat map.
    {
      name: 'Firefox',
      ...others,
      testMatch: ['measurement.spec.ts', 'machine.spec.ts', 'account.spec.ts'],
      use: devices['Desktop Firefox'],
    },
    { name: 'Safari on a phone', ...others, use: devices['iPhone 15'] },
  ],
});

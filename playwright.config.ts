import { defineConfig, devices } from '@playwright/test';

/**
 * Multi-project Playwright config — one entry per demo site under projects/.
 * Run headed:  npx playwright test --headed
 * One site:    npx playwright test --project=example-com --headed
 */
export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: '.uqe/playwright-report' }]],
  outputDir: '.uqe/test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    headless: process.env.UQE_HEADED === '1' ? false : process.env.CI ? true : false,
  },
  projects: [
    {
      name: 'example-com',
      testMatch: 'projects/example-com/tests/web/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://example.com',
      },
    },
    {
      name: 'wikipedia',
      testMatch: 'projects/wikipedia/tests/web/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://www.wikipedia.org',
      },
    },
    {
      name: 'playwright-dev',
      testMatch: 'projects/playwright-dev/tests/web/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://playwright.dev',
      },
    },
    {
      name: 'github',
      testMatch: 'projects/github/tests/web/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://github.com',
      },
    },
    {
      name: 'httpbin',
      testMatch: 'projects/httpbin/tests/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://httpbin.org',
      },
    },
    {
      name: 'mdn',
      testMatch: 'projects/mdn/tests/web/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://developer.mozilla.org',
      },
    },
    {
      name: 'thiago-pivatto',
      testMatch: 'projects/thiago-pivatto/tests/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'https://www.thiagopivatto.com',
      },
    },
  ],
});

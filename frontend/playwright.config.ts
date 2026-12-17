import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests against a running, seeded stack (API + Angular).
 *
 *   php artisan migrate:fresh --seed && php artisan serve   # backend
 *   npm start                                               # frontend on :4200
 *   npm run e2e
 *
 * The tests use the demo accounts, create their own records (prefixed "E2E") and
 * delete them again. They run one at a time because they share one database.
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: 'e2e/.report', open: 'never' }]],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    // Use the installed Chrome instead of downloading a browser.
    channel: process.env['E2E_CHANNEL'] ?? 'chrome',
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'e2e', dependencies: ['setup'], testIgnore: /auth\.setup\.ts/ },
  ],
});

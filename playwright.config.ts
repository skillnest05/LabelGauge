import { defineConfig, devices } from '@playwright/test';

const PORT = 3217;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // The computers of GitHub are slower, and run the site and the browsers at the same time.
  workers: process.env.CI ? 2 : 4,
  timeout: process.env.CI ? 60_000 : 30_000,
  // Nothing on a page takes this long, so a missing button fails quickly.
  expect: { timeout: process.env.CI ? 15_000 : 7_000 },
  forbidOnly: !!process.env.CI,
  // On GitHub, the reason for a failure is also shown on the page of the run.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    actionTimeout: process.env.CI ? 15_000 : 7_000,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  // Tests the real build, so run `npm run build` first.
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/check`,
    // Accounts work without a database, and are gone when the server stops.
    env: {
      // Empty, so that tests never reach the real database named in .env.local.
      MONGODB_URI: '',
      LABELGAUGE_MEMORY_STORE: 'yes',
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
    },
    reuseExistingServer: !process.env.CI,
  },
});

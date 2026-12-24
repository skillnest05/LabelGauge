import { defineConfig, devices } from '@playwright/test';

const PORT = 3217;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  // Nothing on a page takes this long, so a missing button fails quickly.
  expect: { timeout: 7_000 },
  forbidOnly: !!process.env.CI,
  // On GitHub, the reason for a failure is also shown on the page of the run.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    actionTimeout: 7_000,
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
    env: { LABELGAUGE_MEMORY_STORE: 'yes', BETTER_AUTH_URL: `http://localhost:${PORT}` },
    reuseExistingServer: !process.env.CI,
  },
});

import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'rules and maths',
          include: ['tests/**/*.test.ts'],
          exclude: ['**/*.browser.test.ts'],
        },
      },
      {
        test: {
          name: 'real browser',
          include: ['tests/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            // Uses the installed Google Chrome, so nothing extra is downloaded.
            provider: playwright({ launchOptions: { channel: 'chrome' } }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: [
        // Covered by the browser tests in e2e.
        'src/app/**',
        'src/components/**',
        'src/pdf/load.ts',
        // Runs next to the page, where nothing is counted. Every photo test goes through it.
        'src/photo/reader.worker.ts',
        'src/server/server.ts',
        'src/server/session.ts',
        // Need a real database. `npm run test:database` covers them.
        'src/server/mongo-store.ts',
        'src/server/mongo-team-store.ts',
      ],
      reporter: ['text-summary', 'text'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});

import { defineConfig, devices } from '@playwright/test';
import { WEATHER_API_URL } from './tests/e2e/weatherApi';

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3006;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'html',
  timeout: 30000,
  use: {
    // Base URL without path - tests use relative paths from here
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], browserName: 'chromium' },
    },
  ],
  webServer: {
    // In CI, build already ran separately - just serve. Locally, build first.
    command: process.env.CI
      ? 'npm run serve:e2e'
      : 'npm run build && npm run serve:e2e',
    // Local builds point the padel page at the mocked API origin; CI sets the same in its build step.
    env: { NEXT_PUBLIC_WEATHER_API_URL: WEATHER_API_URL },
    url: `http://localhost:${PORT}/website-portfolio/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
  },
});

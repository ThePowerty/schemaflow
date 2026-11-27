import { defineConfig } from '@playwright/test';

const port = process.env.SCHEMAFLOW_TEST_PORT ?? '4173';
const url = 'http://127.0.0.1:' + port + '/schemaflow/';

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.SCHEMAFLOW_CHROMIUM_PATH },
    trace: 'retain-on-failure',
  },
  webServer: { command: 'node tests/serve.mjs', url, reuseExistingServer: !process.env.CI },
});

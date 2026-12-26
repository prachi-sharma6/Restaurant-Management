import { defineConfig, devices } from '@playwright/test';

const port = 4173;

export default defineConfig({
  testDir: './e2e',
  // The files use different tables, so they can run at the same time.
  workers: 2,
  // Some tests play a whole visit on four devices, which takes a small computer a while.
  timeout: 60_000,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${port}`,
    // Windows already has Edge, so nothing needs to be downloaded there.
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx tsx e2e/start-server.ts',
    env: { E2E_PORT: String(port) },
    url: `http://localhost:${port}/api/health`,
    timeout: 60_000,
    stdout: 'pipe',
  },
});

import { defineConfig, devices } from '@playwright/test';
// Everything runs against the real build, served by the real server.
const gpu = { launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }, channel: 'chromium' };
export default defineConfig({
  testDir: 'tests/e2e', timeout: 110000, expect: { timeout: 10000 }, workers: 3, fullyParallel: true, reporter: 'list', forbidOnly: true,
  use: { baseURL: 'http://localhost:8790', screenshot: 'only-on-failure', trace: 'off' },
  webServer: { command: 'node apps/server/src/main.ts', url: 'http://localhost:8790', env: { PORT: '8790', DATA_DIR: 'tools/scratch/e2e-rooms', JOINS_PER_MINUTE: '500' }, reuseExistingServer: false },
  projects: [
    { name: 'desktop', testIgnore: /engines|film/, use: { ...devices['Desktop Chrome'], ...gpu, viewport: { width: 1280, height: 720 } } },
    { name: 'phone', testMatch: /play|access|view/, use: { ...devices['Pixel 7 landscape'], ...gpu } },
    { name: 'tablet', testMatch: /play|view/, use: { ...devices['Galaxy Tab S4 landscape'], ...gpu } },
    { name: 'engines-chromium', testMatch: /engines/, use: { ...devices['Desktop Chrome'], ...gpu } },
    { name: 'engines-firefox', testMatch: /engines/, use: { ...devices['Desktop Firefox'] } },
    { name: 'engines-webkit', testMatch: /engines/, use: { ...devices['Desktop Safari'] } },
    { name: 'film', testMatch: /film/, dependencies: ['desktop', 'phone', 'tablet', 'engines-chromium', 'engines-firefox', 'engines-webkit'], use: { ...devices['Desktop Chrome'], ...gpu, viewport: { width: 1280, height: 720 } } },
  ],
});

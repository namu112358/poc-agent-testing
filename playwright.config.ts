import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3210);

export default defineConfig({
  testDir: './e2e',
  // アプリはサーバ側に 1 つの状態（仮想時刻・蓄電池残量）を持つので、テストは直列に実行する
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `PORT=${PORT} npm start`,
    url: `http://localhost:${PORT}/api/status`,
    reuseExistingServer: true,
  },
});

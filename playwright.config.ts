import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const PORT = Number(process.env.E2E_PORT ?? 3210);

// tests/acceptance/*.feature（日本語の Gherkin）から、実行用のテストを .features-gen/ に生成する。
// 実行前に `npx bddgen` が必要（`npm run e2e` はまとめて行う）。
const bddTestDir = defineBddConfig({
  features: 'tests/acceptance/**/*.feature',
  steps: 'tests/acceptance/steps/**/*.ts',
});

export default defineConfig({
  // アプリはサーバ側に 1 つの状態（仮想時刻・蓄電池残量）を持つので、テストは直列に実行する
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    // 画面の詳細なテスト（テスト設計の e2e ケース）
    { name: 'e2e', testDir: './tests/e2e', use: { ...devices['Desktop Chrome'] } },
    // 受け入れシナリオ
    { name: 'bdd', testDir: bddTestDir, use: { ...devices['Desktop Chrome'] } },
    // グラフの見た目の回帰検査。基準画像が環境に依存するので、明示したときだけ実行する
    { name: 'visual', testDir: './tests/visual', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `PORT=${PORT} npm start`,
    url: `http://localhost:${PORT}/api/status`,
    reuseExistingServer: true,
  },
});

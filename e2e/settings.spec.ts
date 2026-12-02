// spec: specs/dashboard.md
// seed: e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

test.describe('設定', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-018 [UI-09, SET-05] 設定を変更して保存でき、成功が通知されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('mode-select')).toHaveValue('OPTIMIZED');
    await expect(page.getByTestId('reserve-input')).toHaveValue('20');

    // 2. 運転モードと停電時用の残量を変更して保存する
    await page.getByTestId('mode-select').selectOption('SELF_CONSUMPTION');
    await page.getByTestId('reserve-input').fill('30');
    await page.getByTestId('settings-save').click();
    const notice = page.getByTestId('notice');
    await expect(notice).toHaveText('設定を保存し、計画を更新しました');
    await expect(notice).toHaveAttribute('data-kind', 'info');
    await expect(notice).not.toContainText('INVALID_RESERVE');
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 3,?000 Wh を確保/);

    // 3. 再読み込みする
    await page.reload();
    await expect(page.getByTestId('mode-select')).toHaveValue('SELF_CONSUMPTION');
    await expect(page.getByTestId('reserve-input')).toHaveValue('30');
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 3,?000 Wh を確保/);
  });

  test('TC-UI-019 [UI-09, SET-02, API-01] 保存がエラーのときコードとメッセージが通知されること（停電時用の残量 51）', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('soc-detail')).toContainText('停電時用 2,000 Wh');

    // 2. 停電時用の残量に 51 を入れて保存する
    await page.getByTestId('reserve-input').fill('51');
    await page.getByTestId('settings-save').click();
    const notice = page.getByTestId('notice');
    await expect(notice).toContainText('INVALID_RESERVE');
    await expect(notice).toHaveAttribute('data-kind', 'error');
    await expect(notice).toHaveText(/INVALID_RESERVE\].+/);
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 2,?000 Wh を確保/);
    await expect(page.getByRole('status')).not.toContainText('設定を保存し、計画を更新しました');
  });
});

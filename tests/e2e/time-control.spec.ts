// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

test.describe('時刻操作', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-001 [UI-01, EXE-01] 初期表示で現在の日付と時刻が表示されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toBeVisible();

    // 2. now の表示を確認する
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('selected-date')).toContainText('2026-06-01（月）');
  });

  test('TC-UI-002 [UI-01, EXE-06] 終了後に「データの終わり」と表示され、時刻を進めるボタンが押せないこと', async ({ page, request }) => {
    // 1. 終了状態にリセットして再読み込みする
    await resetAndReload(request, page, 336);

    // 2. now を確認する
    await expect(page.getByTestId('now')).toHaveText('データの終わり');
    // 版 1.2 の UI-01: 現在の日付（YYYY-MM-DD）も時刻（HH:MM）も表示されない
    await expect(page.getByTestId('now')).not.toHaveText(/\d{4}-\d{2}-\d{2}/);
    await expect(page.getByTestId('now')).not.toHaveText(/\d{1,2}:\d{2}/);
    await expect(page.getByRole('banner')).not.toHaveText(/\d{4}-\d{2}-\d{2}/);
    await expect(page.getByRole('banner')).not.toHaveText(/\d{1,2}:\d{2}/);

    // 3. 進めるボタンの状態を確認する
    await expect(page.getByRole('button', { name: '30 分進める' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '3 時間進める' })).toBeDisabled();

    // 4. 最初に戻すボタンの状態を確認する
    await expect(page.getByRole('button', { name: '最初に戻す' })).toBeEnabled();

    // 5. 補足確認: GET /api/status
    const statusResponse = await request.get('/api/status');
    expect(statusResponse.ok()).toBeTruthy();
    const status = await statusResponse.json();
    expect(status.finished).toBe(true);
    expect(status.now).toBeNull();

    const dayTabs = page.locator('[data-testid^="day-2026-"]');
    await expect(dayTabs).toHaveCount(7);
    for (const tab of await dayTabs.all()) {
      await expect(tab).toContainText('済');
    }
  });

  test('TC-UI-003 [UI-02, UI-01] 「30 分進める」で 1 コマ進むこと', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 「30 分進める」をクリックする
    await page.getByRole('button', { name: '30 分進める' }).click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:30');
  });

  test('TC-UI-004 [UI-02] 「3 時間進める」で 6 コマ進むこと', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 「3 時間進める」をクリックする
    await page.getByRole('button', { name: '3 時間進める' }).click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 03:00');
  });

  test('TC-UI-005 [UI-02, EXE-07] 「最初に戻す」で初期状態に戻ること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 「3 時間進める」を 2 回クリックする
    await page.getByTestId('advance-6').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 03:00');
    await page.getByTestId('advance-6').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 06:00');
    await expect(page.getByTestId('soc-percent')).not.toHaveText('50.0');

    // 3. 「最初に戻す」をクリックする
    await page.getByRole('button', { name: '最初に戻す' }).click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('soc-percent')).toHaveText('50.0');
    await expect(page.getByTestId('soc-detail')).toHaveText(/5,?000 \/ 10,?000 Wh/);
    await expect(page.getByTestId('selected-date')).toContainText('2026-06-01（月）');
  });

  test('TC-UI-024 [UI-01, EXE-06] 画面を開いたまま最後のコマを実行すると、表示が「データの終わり」に変わりボタンが押せなくなること', async ({ page, request }) => {
    // 1. 6/7 のコマ 47 までリセットして再読み込みする
    await resetAndReload(request, page, 335);
    await expect(page.getByTestId('now')).toHaveText('2026-06-07 23:30');
    await expect(page.getByRole('button', { name: '30 分進める' })).toBeEnabled();

    // 2. 「30 分進める」をクリックする（再読み込みはしない）
    await page.getByRole('button', { name: '30 分進める' }).click();
    await expect(page.getByTestId('now')).toHaveText('データの終わり');
    await expect(page.getByTestId('now')).not.toHaveText(/\d{4}-\d{2}-\d{2}/);
    await expect(page.getByTestId('now')).not.toHaveText(/\d{1,2}:\d{2}/);
    await expect(page.getByRole('button', { name: '30 分進める' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '3 時間進める' })).toBeDisabled();
  });

  test('TC-UI-025 [UI-01, UI-02, EXE-07] 終了状態で「最初に戻す」を押すと、時刻の表示とボタンが元に戻ること', async ({ page, request }) => {
    // 1. 終了状態にリセットして再読み込みする
    await resetAndReload(request, page, 336);
    await expect(page.getByTestId('now')).toHaveText('データの終わり');
    await expect(page.getByRole('button', { name: '30 分進める' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '3 時間進める' })).toBeDisabled();

    // 2. 「最初に戻す」をクリックする（再読み込みはしない）
    await page.getByRole('button', { name: '最初に戻す' }).click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByRole('button', { name: '30 分進める' })).toBeEnabled();
    await expect(page.getByRole('button', { name: '3 時間進める' })).toBeEnabled();
  });
});

// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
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

  test('TC-UI-026 [UI-09, SET-05] 設定の入力を変えただけでは、保存を押すまで変更が要求されないこと', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みし、画面からの PUT /api/settings の記録を始める
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    const puts: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).pathname.endsWith('/api/settings') && req.method() === 'PUT') {
        puts.push(req.url());
      }
    });
    await expect(page.getByTestId('mode-select')).toHaveValue('OPTIMIZED');
    await expect(page.getByTestId('reserve-input')).toHaveValue('20');

    // 2. 運転モードを待機にし、停電時用の残量を 40 にする（保存は押さない）
    await page.getByTestId('mode-select').selectOption('STANDBY');
    await page.getByTestId('reserve-input').fill('40');
    await expect(page.getByTestId('mode-select')).toHaveValue('STANDBY');
    await expect(page.getByTestId('reserve-input')).toHaveValue('40');

    // 3. /api/status を取得する
    const statusResponse = await request.get('/api/status');
    expect(statusResponse.ok()).toBeTruthy();
    const status = await statusResponse.json();
    expect(status.settings.mode).toBe('OPTIMIZED');
    expect(status.settings.reservePercent).toBe(20);
    expect(status.reserveWh).toBe(2000);

    // 4. 画面の状態を確認する
    expect(puts).toHaveLength(0);
    await expect(page.getByTestId('notice')).toHaveText('');
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 2,?000 Wh を確保/);
  });

  test('TC-UI-028 [UI-09, PLN-03, SET-05] 何も変えずに保存すると、両方の項目が送られ、成功が通知され、再計画されないこと', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('mode-select')).toHaveValue('OPTIMIZED');
    await expect(page.getByTestId('reserve-input')).toHaveValue('20');

    // 2. 6/1 の更新履歴（replans）を控える
    const before = await request.get('/api/days/2026-06-01');
    expect(before.ok()).toBeTruthy();
    const replansBefore = (await before.json()).replans;
    expect(replansBefore).toHaveLength(1);
    expect(replansBefore[0].reason).toBe('DAILY');

    // 3. PUT /api/settings を記録し、入力欄を変えずに保存を押す
    const puts: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).pathname.endsWith('/api/settings') && req.method() === 'PUT') {
        puts.push(req.url());
      }
    });
    const saveResponsePromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname.endsWith('/api/settings') && res.request().method() === 'PUT',
    );
    await page.getByTestId('settings-save').click();
    const saveResponse = await saveResponsePromise;
    expect(saveResponse.status()).toBe(200);
    expect(saveResponse.request().postDataJSON()).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });

    // 4. 通知欄を確認する
    const notice = page.getByTestId('notice');
    await expect(notice).toHaveAttribute('data-kind', 'info');
    await expect(notice).toHaveText('設定を保存し、計画を更新しました');
    await expect(notice).not.toHaveText(/\[[A-Z_]+\]/);
    expect(puts).toHaveLength(1);

    // 5. 更新履歴を再取得し、画面の更新履歴も確認する（SETTINGS が加わらない）
    const after = await request.get('/api/days/2026-06-01');
    expect(after.ok()).toBeTruthy();
    expect((await after.json()).replans).toEqual(replansBefore);
    await expect(page.locator('[data-testid^="replan-"]')).toHaveCount(1);

    // 6. 確保量の表示を確認する
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 2,?000 Wh を確保/);
  });

  test('TC-UI-029 [UI-09, SET-05] 停電時用の残量の欄を空にして保存すると、運転モードだけが変更されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await expect(page.getByTestId('mode-select')).toHaveValue('OPTIMIZED');
    await expect(page.getByTestId('reserve-input')).toHaveValue('20');

    // 2. 運転モードを待機にし、停電時用の残量の欄を空にする
    await page.getByTestId('mode-select').selectOption('STANDBY');
    await page.getByTestId('reserve-input').fill('');
    await expect(page.getByTestId('reserve-input')).toHaveValue('');

    // 3. 保存を押し、PUT /api/settings の応答と要求本文を確認する
    const saveResponsePromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname.endsWith('/api/settings') && res.request().method() === 'PUT',
    );
    await page.getByTestId('settings-save').click();
    const saveResponse = await saveResponsePromise;
    expect(saveResponse.status()).toBe(200);
    const body = saveResponse.request().postDataJSON();
    expect(body.mode).toBe('STANDBY');
    // 項目なしでも null でも「指定していない」（SET-05）
    expect(body.reservePercent ?? null).toBeNull();

    // 4. 通知欄を確認する
    const notice = page.getByTestId('notice');
    await expect(notice).toHaveAttribute('data-kind', 'info');
    await expect(notice).toHaveText('設定を保存し、計画を更新しました');
    await expect(notice).not.toHaveText(/\[[A-Z_]+\]/);

    // 5. /api/status を取得する（指定しなかった項目は変わらない）
    const statusResponse = await request.get('/api/status');
    expect(statusResponse.ok()).toBeTruthy();
    const status = await statusResponse.json();
    expect(status.settings.mode).toBe('STANDBY');
    expect(status.settings.reservePercent).toBe(20);
    expect(status.reserveWh).toBe(2000);

    // 6. 確保量の表示を確認する
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 2,?000 Wh を確保/);
  });
});

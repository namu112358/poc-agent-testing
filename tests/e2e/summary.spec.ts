// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

test.describe('サマリ表示', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-006 [UI-03, API-04] 蓄電池の残量が %・Wh・確保量で表示されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 蓄電池の残量カードを確認する
    await expect(page.getByTestId('soc-percent')).toHaveText('50.0');
    await expect(page.getByTestId('kpi-soc')).toContainText('50.0%');
    await expect(page.getByTestId('soc-detail')).toHaveText(/5,?000 \/ 10,?000 Wh/);
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 2,?000 Wh を確保/);
  });

  test('TC-UI-007 [UI-03, SUM-08, PLN-08] 待機モードにすると今日の見込み電気代が 37 円になること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 待機モードを選んで保存する
    await page.getByTestId('mode-select').selectOption('STANDBY');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('notice')).toContainText('設定を保存し、計画を更新しました');

    // 3. 今日の電気代（見込み）カードを確認する
    await expect(page.getByTestId('projected-cost')).toHaveText('37');
    await expect(page.getByTestId('kpi-cost')).toContainText('37円');
    await expect(page.getByTestId('cost-detail')).toContainText('ここまでの実績 0 円');
  });

  test('TC-UI-008 [UI-03, SUM-02, SUM-04, SUM-05, SUM-06] 今日の実績・節約額・自給率・自家消費率が API の集計と同じ値で表示されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 「3 時間進める」を 4 回クリックする
    for (const time of ['03:00', '06:00', '09:00', '12:00']) {
      await page.getByTestId('advance-6').click();
      await expect(page.getByTestId('now')).toHaveText(`2026-06-01 ${time}`);
    }
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 12:00');

    // 3. API から今日の集計を取得する
    const response = await request.get('/api/days/2026-06-01');
    expect(response.status()).toBe(200);
    const { summary } = await response.json();
    expect(summary.actualSlots).toBe(24);
    expect(summary.costYen).not.toBeUndefined();
    expect(summary.savingYen).not.toBeUndefined();
    expect(summary.selfSufficiencyPercent).not.toBeUndefined();
    expect(summary.selfConsumptionPercent).not.toBeUndefined();

    // 4. 電気代の実績を比べる
    await expect(page.getByTestId('cost-detail')).toContainText(`ここまでの実績 ${summary.costYen} 円`);
    await expect(page.getByTestId('sum-cost')).toHaveText(`${summary.costYen} 円`);

    // 5. 節約額を比べる
    await expect(page.getByTestId('saving')).toHaveText(`${summary.savingYen}`);
    await expect(page.getByTestId('kpi-saving')).toContainText(`${summary.savingYen}円`);

    // 6. 自給率を比べる
    await expect(page.getByTestId('self-sufficiency')).toHaveText(
      summary.selfSufficiencyPercent === null ? '-' : summary.selfSufficiencyPercent.toFixed(1),
    );

    // 7. 自家消費率を比べる
    await expect(page.getByTestId('self-detail')).toHaveText(
      summary.selfConsumptionPercent === null
        ? '発電の実績はまだありません'
        : `発電の自家消費率 ${summary.selfConsumptionPercent.toFixed(1)}%`,
    );
  });
});

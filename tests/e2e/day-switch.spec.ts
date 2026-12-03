// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

test.describe('日付切替', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-009 [UI-04] 初期表示が今日であること（今日が 6/2 のとき）', async ({ page, request }) => {
    // 1. 6/2 になるまで進めた状態にリセットして再読み込みする
    await resetAndReload(request, page, 48);
    await expect(page.getByTestId('now')).toHaveText('2026-06-02 00:00');

    // 2. 表示中の日付を確認する
    await expect(page.getByTestId('selected-date')).toContainText('2026-06-02（火）');
    const todayTab = page.getByTestId('day-2026-06-02');
    await expect(todayTab).toHaveAttribute('aria-pressed', 'true');
    await expect(todayTab).toContainText('今日');
    await expect(page.getByRole('heading', { name: /2026-06-02（火）/ })).toBeVisible();

    // 3. 明細のコマ 23 と 24 の行を確認する
    await expect(page.getByTestId('slot-23').getByRole('cell').nth(4)).toHaveText('1,500');
    await expect(page.getByTestId('slot-24').getByRole('cell').nth(4)).toHaveText('670');
  });

  test('TC-UI-010 [UI-04, UI-10] 日付を切り替えるとその日のグラフ・まとめ・更新履歴・明細が表示されること（6/4 曇→雨）', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 6/4 のタブをクリックする
    await page.getByTestId('day-2026-06-04').click();
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-04（木）');
    await expect(page.getByTestId('day-2026-06-04')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 3. グラフを確認する
    await expect(page.getByRole('heading', { name: /2026-06-04（木） の電力/ })).toBeVisible();
    const supply = page.getByTestId('chart-supply');
    await expect(supply.locator('line.now')).toHaveCount(0);
    await expect(supply.locator('path.line.s1:not(.dashed), path.line.s2:not(.dashed)')).toHaveCount(0);
    for (const series of ['s1', 's2']) {
      const dashed = supply.locator(`path.dashed.${series}`);
      await expect(dashed).toHaveCount(1);
      const pointCount = await dashed.evaluate(
        (path) => (path.getAttribute('d') ?? '').match(/[ML][\d.\-]+,[\d.\-]+/g)?.length ?? 0,
      );
      expect(pointCount).toBe(48);
    }

    // 4. まとめを確認する
    const summary = page.getByTestId('summary');
    await expect(summary).toBeVisible();
    await expect(page.getByTestId('sum-load')).toHaveText('0 Wh');
    await expect(page.getByTestId('sum-pv')).toHaveText('0 Wh');
    await expect(page.getByTestId('sum-import')).toHaveText('0 Wh');
    await expect(page.getByTestId('sum-export')).toHaveText('0 Wh');
    await expect(page.getByTestId('sum-battery')).toHaveText('0 / 0 Wh');
    await expect(page.getByTestId('sum-cost')).toHaveText('0 円');
    await expect(page.getByTestId('sum-error')).toHaveText('-');

    // 5. 更新履歴を確認する
    await expect(page.locator('[data-testid^="replan-"]')).toHaveCount(0);
    await expect(page.getByTestId('replans')).toContainText('この日の計画はまだありません');

    // 6. 明細を確認する
    const rows = page.locator('[data-testid^="slot-"]');
    await expect(rows).toHaveCount(48);
    await expect(page.getByTestId('slot-16').getByRole('cell').nth(4)).toHaveText('450');
    await expect(page.getByTestId('slot-24').getByRole('cell').nth(4)).toHaveText('220');
    for (let i = 0; i < 48; i++) {
      await expect(page.getByTestId(`slot-${i}`).getByRole('cell').nth(1)).toHaveText('予測');
    }

    // 7. 見込み電気代を確認する
    const day4 = await request.get('/api/days/2026-06-04');
    expect(day4.status()).toBe(200);
    expect((await day4.json()).summary.projectedCostYen).toBeNull();
    const day1 = await request.get('/api/days/2026-06-01');
    expect(day1.status()).toBe(200);
    const todayProjectedCostYen = (await day1.json()).summary.projectedCostYen;
    // projected-cost は「今日の」見込み電気代（UI-03）なので、日付を切り替えても 6/1 の値のまま。
    await expect(page.getByTestId('projected-cost')).toHaveText(`${todayProjectedCostYen}`);
    // 注: ケース期待の「選択した日の見込み電気代は値なしの表示」に当たる要素が画面になく、
    // 画面では検証できない（reports/findings/discrepancies.md E1、人の判定待ち）。
  });

  test('TC-UI-022 [UI-11] 今日を表示中に日付が変わると新しい今日に切り替わること', async ({ page, request }) => {
    // 1. 6/1 の 23:30 にリセットして再読み込みする
    await resetAndReload(request, page, 47);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 23:30');
    await expect(page.getByTestId('selected-date')).toContainText('2026-06-01（月）');
    await expect(page.getByTestId('day-2026-06-01')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('day-2026-06-01')).toContainText('今日');

    // 2. 「30 分進める」をクリックする
    await page.getByTestId('advance-1').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-02 00:00');
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-02（火）');
    await expect(page.getByTestId('day-2026-06-02')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('day-2026-06-02')).toContainText('今日');
    await expect(page.getByTestId('day-2026-06-01')).toContainText('済');
  });

  test('TC-UI-023 [UI-11] 今日以外を表示中に日付が変わっても表示中の日付が変わらないこと', async ({ page, request }) => {
    // 1. 6/1 の 23:30 にリセットして再読み込みする
    await resetAndReload(request, page, 47);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 23:30');

    // 2. 6/3 のタブをクリックする
    await page.getByTestId('day-2026-06-03').click();
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-03（水）');

    // 3. 「30 分進める」をクリックする
    await page.getByTestId('advance-1').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-02 00:00');
    await expect(page.getByTestId('day-2026-06-02')).toContainText('今日');
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-03（水）');
    await expect(page.getByTestId('day-2026-06-03')).toHaveAttribute('aria-pressed', 'true');
  });

  test('TC-UI-027 [UI-04, EXE-06] 終了状態で画面を開くと最後の日が表示されること', async ({ page, request }) => {
    const toNumber = (text: string | null) => Number((text ?? '').replace(/,/g, ''));

    // 1. 336 コマ進めた状態（終了状態）にリセットして再読み込みする
    await resetAndReload(request, page, 336);
    await expect(page.getByTestId('now')).toHaveText('データの終わり');

    // 2. 6/7 の明細を API から取得する
    const response = await request.get('/api/days/2026-06-07');
    expect(response.status()).toBe(200);
    const { slots } = await response.json();
    expect(slots).toHaveLength(48);
    for (const slot of slots) {
      expect(slot.status).toBe('ACTUAL');
    }
    expect(slots[0].actual).not.toBeNull();
    expect(slots[47].actual).not.toBeNull();

    // 3. 表示中の日付を確認する（終了状態には今日がないので、データの最後の日）
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-07（日）');
    await expect(page.getByTestId('day-2026-06-07')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: /2026-06-07（日）/ })).toBeVisible();

    // 4. 明細は 48 行すべて実績
    const rows = page.locator('[data-testid^="slot-"]');
    await expect(rows).toHaveCount(48);
    for (let i = 0; i < 48; i++) {
      await expect(page.getByTestId(`slot-${i}`).getByRole('cell').nth(1)).toHaveText('実績');
    }

    // 5.〜6. コマ 0 とコマ 47 の行を API の実績と比べる
    for (const slot of [0, 47]) {
      const actual = slots[slot].actual;
      const cells = page.getByTestId(`slot-${slot}`).getByRole('cell');
      const actualColumns: Array<[number, number]> = [
        [3, actual.loadWh],
        [4, actual.pvWh],
        [6, actual.chargeWh],
        [7, actual.dischargeWh],
        [8, actual.importWh],
        [9, actual.exportWh],
        [10, actual.socEndWh],
      ];
      for (const [index, value] of actualColumns) {
        expect(toNumber(await cells.nth(index).textContent())).toBe(value);
      }
    }
  });
});

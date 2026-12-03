// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

const toNumber = (text: string | null) => Number((text ?? '').replace(/,/g, ''));

test.describe('明細', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-020 [UI-10, API-08] 明細の表が 48 行で、実行済みは実績、未実行は計画を表示すること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 待機モードを選んで保存する
    await page.getByTestId('mode-select').selectOption('STANDBY');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('notice')).toContainText('設定を保存し、計画を更新しました');

    // 3. 「30 分進める」をクリックする
    await page.getByTestId('advance-1').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:30');

    // 4. API から今日の明細を取得する
    const response = await request.get('/api/days/2026-06-01');
    expect(response.status()).toBe(200);
    const { slots } = await response.json();
    expect(slots[0].status).toBe('ACTUAL');
    expect(slots[1].status).toBe('PLANNED');
    expect(slots[1].plan.importWh).toBe(150);
    expect(slots[23].plan.exportWh).toBe(1300);

    // 5. 行数・時刻列・区分を確認する
    const rows = page.locator('[data-testid^="slot-"]');
    await expect(rows).toHaveCount(48);
    for (let i = 0; i < 48; i++) {
      const hh = String(Math.floor(i / 2)).padStart(2, '0');
      const mm = i % 2 === 0 ? '00' : '30';
      await expect(page.getByTestId(`slot-${i}`).getByRole('cell').nth(0)).toHaveText(`${hh}:${mm}`);
    }
    await expect(page.getByTestId('slot-0').getByRole('cell').nth(1)).toHaveText('実績');
    for (let i = 1; i < 48; i++) {
      await expect(page.getByTestId(`slot-${i}`).getByRole('cell').nth(1)).toHaveText('計画');
    }

    // 6. コマ 0 の行を API の実績と比べる
    const actual = slots[0].actual;
    const cells0 = page.getByTestId('slot-0').getByRole('cell');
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
      expect(toNumber(await cells0.nth(index).textContent())).toBe(value);
    }

    // 7. コマ 1 を plan と、コマ 23 を plan と比べる
    for (const slot of [1, 23]) {
      const plan = slots[slot].plan;
      const cells = page.getByTestId(`slot-${slot}`).getByRole('cell');
      const planColumns: Array<[number, number]> = [
        [3, plan.loadWh],
        [4, plan.pvWh],
        [6, plan.chargeWh],
        [7, plan.dischargeWh],
        [8, plan.importWh],
        [9, plan.exportWh],
        [10, plan.socEndWh],
      ];
      for (const [index, value] of planColumns) {
        expect(toNumber(await cells.nth(index).textContent())).toBe(value);
      }
    }
    await expect(page.getByTestId('slot-1').getByRole('cell').nth(8)).toHaveText(/^150$/);
    await expect(page.getByTestId('slot-23').getByRole('cell').nth(9)).toHaveText(/^1,?300$/);
  });

  test('TC-UI-021 [UI-10, PLN-01] 計画のない日の明細は予測の値を表示すること（6/6 土、晴→晴）', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 6/6 のタブをクリックする
    await page.getByTestId('day-2026-06-06').click();
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-06（土）');
    await expect(page.locator('[data-testid^="slot-"]')).toHaveCount(48);

    // 3. コマ 12 の行を確認する
    const cells12 = page.getByTestId('slot-12').getByRole('cell');
    await expect(cells12.nth(3)).toHaveText('150');
    await expect(cells12.nth(1)).toHaveText('予測');
    for (const index of [6, 7, 8, 9, 10]) {
      await expect(cells12.nth(index)).toHaveText('-');
    }

    // 4. コマ 20 の行を確認する
    const cells20 = page.getByTestId('slot-20').getByRole('cell');
    await expect(cells20.nth(3)).toHaveText('450');
    await expect(cells20.nth(1)).toHaveText('予測');

    // 5. コマ 16 の行を確認する
    const cells16 = page.getByTestId('slot-16').getByRole('cell');
    await expect(cells16.nth(4)).toHaveText(/^1,?000$/);
    await expect(cells16.nth(1)).toHaveText('予測');
  });
});

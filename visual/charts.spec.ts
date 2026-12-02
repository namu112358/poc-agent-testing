import { expect, test } from '@playwright/test';

// グラフの見た目の回帰検査。
// 色・線種・重なり・はみ出しは DOM の検証では確かめにくいので、基準画像と比べる。
// 基準画像は描画環境（OS とフォント）に依存するため、作成した環境でだけ実行する:
//   基準の作成・更新: npm run visual -- --update-snapshots
//   検査:             npm run visual
test.describe('グラフの見た目', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('slot-47')).toBeVisible();
  });

  for (const chart of ['chart-supply', 'chart-grid', 'chart-soc']) {
    test(`${chart}（6/3 13:00）`, async ({ page }) => {
      await expect(page.getByTestId(chart)).toHaveScreenshot(`${chart}.png`);
    });
  }
});

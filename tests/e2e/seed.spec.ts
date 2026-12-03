import { test, expect } from '@playwright/test';

// すべての E2E テストの出発点。
// 仮想時刻を 2026-06-03 13:00（先頭から 122 コマ）に戻してから画面を開く。
// この時点で、朝の発電が予報を下回ったことによる再計画が 1 回済んでいる。
test.describe('seed', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('seed', async ({ page }) => {
    // generate code here.
  });
});

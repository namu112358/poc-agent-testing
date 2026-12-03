import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// アクセシビリティの自動検査（WCAG 2.1 の A・AA）。
// 仕様書に要件はないが、機械的に検出できる問題を画面の代表的な状態で確かめる。
// 検出できるのは問題の一部で、合格しても利用しやすさを保証するものではない。
const STATES: { name: string; advanceSlots: number; prepare?: 'error' }[] = [
  { name: '初期状態（6/1 00:00、実績なし）', advanceSlots: 0 },
  { name: '日中（6/3 13:00、実績と計画が混在）', advanceSlots: 122 },
  { name: 'エラー通知の表示中', advanceSlots: 122, prepare: 'error' },
];

for (const state of STATES) {
  test(`アクセシビリティ: ${state.name}`, async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: state.advanceSlots } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('slot-47')).toBeVisible();

    if (state.prepare === 'error') {
      await page.getByTestId('reserve-input').fill('60');
      await page.getByTestId('settings-save').click();
      await expect(page.getByTestId('notice')).toContainText('INVALID_RESERVE');
    }

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const summary = results.violations.map((v) => `${v.id}（${v.impact}）: ${v.help} × ${v.nodes.length}`);
    expect(summary).toEqual([]);
  });
}

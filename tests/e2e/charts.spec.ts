// spec: docs/test-design/screen-test-plan.md
// seed: tests/e2e/seed.spec.ts
import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

const SLOT_WIDTH = 668 / 48;
const centerX = (i: number) => 44 + (i + 0.5) * SLOT_WIDTH;
const leftX = (i: number) => 44 + i * SLOT_WIDTH;

async function resetAndReload(request: APIRequestContext, page: Page, advanceSlots: number) {
  const response = await request.post('/api/admin/reset', { data: { advanceSlots } });
  expect(response.ok()).toBeTruthy();
  await page.reload();
}

type PathInfo = { cls: string; dash: string; points: { x: number; y: number }[] };

// svg 内の path を、クラス・実際に適用される stroke-dasharray・d の座標列として読む
async function readPaths(svg: Locator): Promise<PathInfo[]> {
  return svg.locator('path').evaluateAll((paths) =>
    paths.map((p) => ({
      cls: p.getAttribute('class') ?? '',
      dash: getComputedStyle(p).strokeDasharray,
      points: (p.getAttribute('d')?.match(/[ML][\d.\-]+,[\d.\-]+/g) ?? []).map((s) => {
        const [x, y] = s.slice(1).split(',').map(Number);
        return { x, y };
      }),
    })),
  );
}

function pickPath(paths: PathInfo[], include: string[], exclude: string[] = []) {
  const found = paths.filter((p) => {
    const classes = p.cls.split(/\s+/);
    return include.every((c) => classes.includes(c)) && exclude.every((c) => !classes.includes(c));
  });
  expect(found).toHaveLength(1);
  return found[0];
}

test.describe('グラフ', () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post('/api/admin/reset', { data: { advanceSlots: 122 } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await expect(page.getByTestId('now')).toHaveText('2026-06-03 13:00');
  });

  test('TC-UI-011 [UI-05] 消費と発電のグラフで実績が実線、予測が破線で描かれること', async ({ page, request }) => {
    // 1. 初期状態にリセットし、「3 時間進める」を 4 回押して 12:00 にする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    for (const time of ['03:00', '06:00', '09:00', '12:00']) {
      await page.getByTestId('advance-6').click();
      await expect(page.getByTestId('now')).toHaveText(`2026-06-01 ${time}`);
    }
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 12:00');

    // 2. chart-supply の path を取得する
    const svg = page.getByTestId('chart-supply');
    await expect(svg.locator('path.line.s1:not(.dashed)')).toHaveCount(1);
    await expect(svg.locator('path.line.dashed.s1')).toHaveCount(1);
    await expect(svg.locator('path.line.s2:not(.dashed)')).toHaveCount(1);
    await expect(svg.locator('path.line.dashed.s2:not(.thin)')).toHaveCount(1);
    const paths = await readPaths(svg);

    const solidLoad = pickPath(paths, ['line', 's1'], ['dashed']);
    const solidPv = pickPath(paths, ['line', 's2'], ['dashed']);
    const dashedLoad = pickPath(paths, ['line', 'dashed', 's1']);
    const dashedPv = pickPath(paths, ['line', 'dashed', 's2'], ['thin']);

    for (const solid of [solidLoad, solidPv]) {
      expect(solid.dash).toBe('none');
      expect(solid.points).toHaveLength(24);
      expect(solid.points[0].x).toBeCloseTo(51.0, 1);
      expect(solid.points[23].x).toBeCloseTo(371.0, 1);
      // 実線の x はコマ 0〜23 の中心に対応し、コマ 24 以降の点はない
      solid.points.forEach((pt, i) => expect(pt.x).toBeCloseTo(centerX(i), 1));
      expect(Math.max(...solid.points.map((pt) => pt.x))).toBeLessThan(centerX(24) - 1);
    }

    for (const dashed of [dashedLoad, dashedPv]) {
      expect(dashed.dash).toBe('5px, 4px');
      expect(dashed.points).toHaveLength(25);
      // 先頭は最後の実績点（コマ 23）、残り 24 点がコマ 24〜47
      expect(dashed.points[0].x).toBeCloseTo(371.0, 1);
      expect(dashed.points[24].x).toBeCloseTo(705.0, 1);
      dashed.points.slice(1).forEach((pt, k) => expect(pt.x).toBeCloseTo(centerX(24 + k), 1));
      // コマ 0〜22 に破線の点はない
      expect(Math.min(...dashed.points.map((pt) => pt.x))).toBeGreaterThan(centerX(22) + 1);
    }

    // 破線の先頭は実線の最後の点と同じ座標でつながっている
    expect(dashedLoad.points[0].y).toBeCloseTo(solidLoad.points[23].y, 1);
    expect(dashedPv.points[0].y).toBeCloseTo(solidPv.points[23].y, 1);
  });

  test('TC-UI-012 [UI-05] 実行済みの範囲にだけ発電の当初予測が重ねて描かれること', async ({ page, request }) => {
    // 1. 24 コマ進めた状態にリセットして再読み込みする
    await resetAndReload(request, page, 24);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 12:00');

    // 2. 発電の当初予測（細い破線）を取得する
    const svg = page.getByTestId('chart-supply');
    await expect(svg.locator('path.line.dashed.thin.s2')).toHaveCount(1);
    const paths = await readPaths(svg);
    const thin = pickPath(paths, ['line', 'dashed', 'thin', 's2']);
    expect(thin.dash).toBe('2px, 3px');
    await expect(svg.locator('path.line.dashed.thin.s2')).toHaveCSS('stroke-width', '1.2px');
    expect(thin.points).toHaveLength(24);
    expect(thin.points[0].x).toBeCloseTo(51.0, 1);
    expect(thin.points[23].x).toBeCloseTo(371.0, 1);
    // コマ 24 以降に当初予測の線はない
    expect(Math.max(...thin.points.map((pt) => pt.x))).toBeLessThanOrEqual(371.0 + 0.1);

    // 3. dashed かつ thin の path はこの 1 本のみ（予測の太い破線と区別できる）
    expect(paths.filter((p) => p.cls.split(/\s+/).includes('dashed') && p.cls.split(/\s+/).includes('thin'))).toHaveLength(1);
    const thick = paths.filter((p) => p.cls.split(/\s+/).includes('dashed') && !p.cls.split(/\s+/).includes('thin'));
    expect(thick.length).toBeGreaterThan(0);
    for (const p of thick) expect(p.dash).toBe('5px, 4px');
  });

  test('TC-UI-013 [UI-06] 買電が上向き、売電が下向きの棒で描かれ、計画は淡く表示されること', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みする
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');

    // 2. 待機モードを選んで保存する
    await page.getByTestId('mode-select').selectOption('STANDBY');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('notice')).toContainText('設定を保存し、計画を更新しました');

    // 3. 「3 時間進める」を 4 回押す
    for (const time of ['03:00', '06:00', '09:00', '12:00']) {
      await page.getByTestId('advance-6').click();
      await expect(page.getByTestId('now')).toHaveText(`2026-06-01 ${time}`);
    }
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 12:00');

    // 4. API から実績と計画を取得する
    const response = await request.get('/api/days/2026-06-01');
    expect(response.status()).toBe(200);
    const { slots } = await response.json();
    expect(slots[24].plan.exportWh).toBe(1300);

    // 5. chart-grid の rect と line.axis を取得する
    const svg = page.getByTestId('chart-grid');
    await expect(svg.locator('rect')).toHaveCount(48);
    await expect(svg.locator('rect.planned')).toHaveCount(24);
    const axisY = Number(await svg.locator('line.axis').first().getAttribute('y1'));
    const bars = await svg.locator('rect').evaluateAll((rects) =>
      rects.map((r) => ({
        cls: r.getAttribute('class') ?? '',
        y: Number(r.getAttribute('y')),
        height: Number(r.getAttribute('height')),
        opacity: Number(getComputedStyle(r).opacity),
      })),
    );
    expect(bars).toHaveLength(48);

    // 6. コマ 0〜23（実績）を API の実績と照合する
    let importBars = 0;
    let exportBars = 0;
    for (let i = 0; i < 24; i++) {
      const { importWh, exportWh } = slots[i].actual;
      const bar = bars[i];
      expect(bar.opacity).toBe(1);
      expect(bar.cls.split(/\s+/)).not.toContain('planned');
      if (importWh > 0) {
        importBars++;
        expect(bar.cls.split(/\s+/)).toEqual(expect.arrayContaining(['bar', 's3']));
        expect(bar.y + bar.height).toBeCloseTo(axisY, 1);
        expect(bar.y).toBeLessThan(axisY);
      }
      if (exportWh > 0) {
        exportBars++;
        expect(bar.cls.split(/\s+/)).toEqual(expect.arrayContaining(['bar', 's4']));
        expect(bar.y).toBeCloseTo(axisY, 1);
        expect(bar.y + bar.height).toBeGreaterThan(axisY);
      }
    }
    // 買電・売電の両方が実績に現れていること（判定が空振りでないことの確認）
    expect(importBars).toBeGreaterThan(0);
    expect(exportBars).toBeGreaterThan(0);

    // 7. コマ 24 以降（計画）の rect を確認する
    expect(bars[24].cls.split(/\s+/)).toEqual(expect.arrayContaining(['bar', 's4', 'planned']));
    expect(bars[24].y).toBeCloseTo(axisY, 1);
    expect(bars[24].y + bars[24].height).toBeGreaterThan(axisY);
    expect(bars[24].opacity).toBeCloseTo(0.4, 2);
    expect(bars[24].opacity).toBeLessThan(bars[23].opacity);
    for (let i = 24; i < 48; i++) {
      expect(bars[i].cls.split(/\s+/)).toContain('planned');
      expect(bars[i].opacity).toBeLessThan(bars[23].opacity);
    }
  });

  test('TC-UI-014 [UI-07, SET-03] 残量のグラフで実績が実線、計画が破線で描かれ、停電時用の残量の基準線があること', async ({ page, request }) => {
    // 1. 24 コマ進めた状態にリセットして再読み込みする
    await resetAndReload(request, page, 24);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 12:00');

    // 2. chart-soc の path を取得する
    const svg = page.getByTestId('chart-soc');
    await expect(svg.locator('path.line.s5:not(.dashed)')).toHaveCount(1);
    await expect(svg.locator('path.line.dashed.s5')).toHaveCount(1);
    const paths = await readPaths(svg);
    const solid = pickPath(paths, ['line', 's5'], ['dashed']);
    const dashed = pickPath(paths, ['line', 'dashed', 's5']);
    expect(solid.dash).toBe('none');
    expect(solid.points).toHaveLength(24);
    expect(solid.points[0].x).toBeCloseTo(51.0, 1);
    expect(solid.points[23].x).toBeCloseTo(371.0, 1);
    expect(dashed.dash).toBe('5px, 4px');
    expect(dashed.points).toHaveLength(25);
    expect(dashed.points[0].x).toBeCloseTo(371.0, 1);
    expect(dashed.points[0].y).toBeCloseTo(solid.points[23].y, 1);
    expect(dashed.points[24].x).toBeCloseTo(705.0, 1);

    // 3. 基準線・0% の線を確認する
    const axisY = Number(await svg.locator('line.axis').first().getAttribute('y1'));
    expect(axisY).toBeCloseTo(120, 1);
    const reference = svg.locator('line.reference');
    await expect(reference).toHaveCount(1);
    const expectedY = axisY - (20 / 100) * (axisY - 10);
    expect(expectedY).toBeCloseTo(98, 1);
    await expect(reference).toHaveAttribute('y1', '98');
    await expect(reference).toHaveAttribute('y2', '98');
    await expect(svg.locator('text', { hasText: '停電時用 20%' })).toBeVisible();
    await expect(reference).toHaveAttribute('x1', '44');
    await expect(reference).toHaveAttribute('x2', '712');
  });

  test('TC-UI-015 [UI-07, UI-09] 停電時用の残量を変えると基準線が動くこと', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みし、基準線の位置を控える
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    const svg = page.getByTestId('chart-soc');
    const reference = svg.locator('line.reference');
    await expect(reference).toHaveAttribute('y1', '98');
    await expect(page.getByTestId('soc-detail')).toContainText('停電時用 2,000 Wh');

    // 2. 停電時用の残量を 40 にして保存する
    await page.getByTestId('reserve-input').fill('40');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('notice')).toContainText('設定を保存し、計画を更新しました');

    // 3. 基準線の位置と確保量表示を確認する
    await expect(reference).toHaveCount(1);
    await expect(reference).toHaveAttribute('y1', '76');
    await expect(reference).toHaveAttribute('y2', '76');
    await expect(svg.locator('text', { hasText: '停電時用 40%' })).toBeVisible();
    await expect(page.getByTestId('soc-detail')).toHaveText(/停電時用 4,?000 Wh を確保/);
  });

  test('TC-UI-016 [UI-08] 今日のグラフに現在位置が示され、ほかの日には示されないこと', async ({ page, request }) => {
    // 1. 初期状態にリセットし、「3 時間進める」を 1 回押す
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    await page.getByTestId('advance-6').click();
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 03:00');

    // 2. 今日のグラフの現在位置を確認する
    for (const id of ['chart-supply', 'chart-grid', 'chart-soc']) {
      const svg = page.getByTestId(id);
      const nowLine = svg.locator('line.now');
      await expect(nowLine).toHaveCount(1);
      const x1 = Number(await nowLine.getAttribute('x1'));
      const x2 = Number(await nowLine.getAttribute('x2'));
      expect(x1).toBeCloseTo(127.5, 1);
      expect(x2).toBeCloseTo(leftX(6), 1);
      await expect(svg.locator('text', { hasText: '現在' })).toBeVisible();
    }

    // 3. 6/2 のタブをクリックする
    await page.getByTestId('day-2026-06-02').click();
    await expect(page.getByTestId('selected-date')).toHaveText('2026-06-02（火）');

    // 4. 6/2 のグラフに現在位置がないことを確認する
    for (const id of ['chart-supply', 'chart-grid', 'chart-soc']) {
      const svg = page.getByTestId(id);
      await expect(svg.locator('line.now')).toHaveCount(0);
      await expect(svg.locator('text', { hasText: '現在' })).toHaveCount(0);
    }
  });

  test('TC-UI-017 [UI-08] グラフにポインタを置くとそのコマの値が表示されること（コマ 16）', async ({ page, request }) => {
    // 1. 初期状態にリセットして再読み込みし、ツールチップが非表示であることを確認する
    await resetAndReload(request, page, 0);
    await expect(page.getByTestId('now')).toHaveText('2026-06-01 00:00');
    const tooltip = page.locator('#tooltip');
    const svg = page.getByTestId('chart-supply');
    const cursor = svg.locator('line.cursor');
    await expect(tooltip).toBeHidden();
    await expect(cursor).toHaveAttribute('visibility', 'hidden');

    // 2. コマ 16 の中心にポインタを置く
    const box = await svg.boundingBox();
    expect(box).not.toBeNull();
    const x = (centerX(16) * box!.width) / 720;
    const y = (92 * box!.height) / 200;
    await svg.hover({ position: { x, y } });
    await expect(cursor).toHaveAttribute('visibility', 'visible');
    await expect(tooltip).toBeVisible();
    expect(Number(await cursor.getAttribute('x1'))).toBeCloseTo(273.625, 1);
    expect(Number(await cursor.getAttribute('x2'))).toBeCloseTo(273.625, 1);

    // 3. ツールチップの内容を確認する
    await expect(tooltip.locator('strong')).toContainText('08:00');
    await expect(tooltip.locator('div', { hasText: '消費' }).first().locator('b')).toHaveText('200 Wh');
    await expect(tooltip.locator('div', { hasText: '発電' }).first().locator('b')).toHaveText('1,000 Wh');

    // 4. ポインタをグラフ外へ動かす
    await page.mouse.move(5, 5);
    await expect(tooltip).toBeHidden();
  });
});

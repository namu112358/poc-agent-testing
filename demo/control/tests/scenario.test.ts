import { describe, expect, it } from 'vitest';
import { BATTERY, PV_SLOT_RATED_WH, SLOTS_PER_DAY } from '../src/domain/config';
import { forecastLoad, isValidDate } from '../src/domain/forecast';
import { defaultScenario } from '../src/domain/scenario';
import { at } from './helpers';

// scenario.ts はデモ用データの生成（要件の対象外）。他のテストが前提とする性質だけを確認する。
describe('defaultScenario', () => {
  it('2026-06-01 から連続する 7 日分で、初期残量は 5000Wh', () => {
    const scenario = defaultScenario();
    expect(scenario.initialSocWh).toBe(5_000);
    expect(scenario.days.map((d) => d.date)).toEqual([
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
      '2026-06-04',
      '2026-06-05',
      '2026-06-06',
      '2026-06-07',
    ]);
    for (const day of scenario.days) expect(isValidDate(day.date)).toBe(true);
  });

  it('呼び出すたびに同じ値を返す（再現可能）', () => {
    expect(defaultScenario()).toEqual(defaultScenario());
  });

  it('呼び出しごとに独立した配列を返す', () => {
    const first = defaultScenario();
    at(first.days, 0).actualLoadWh[0] = -1;
    expect(at(at(defaultScenario().days, 0).actualLoadWh, 0)).not.toBe(-1);
  });

  it('実績は 48 コマ分・10Wh 単位・0 以上で、発電は定格以下、夜間の発電は 0', () => {
    for (const day of defaultScenario().days) {
      expect(day.actualLoadWh).toHaveLength(SLOTS_PER_DAY);
      expect(day.actualPvWh).toHaveLength(SLOTS_PER_DAY);
      day.actualLoadWh.forEach((wh) => {
        expect(wh % 10).toBe(0);
        expect(wh).toBeGreaterThan(0);
      });
      day.actualPvWh.forEach((wh, slot) => {
        expect(wh % 10).toBe(0);
        expect(wh).toBeGreaterThanOrEqual(0);
        expect(wh).toBeLessThanOrEqual(PV_SLOT_RATED_WH);
        if (slot < 10 || slot > 37) expect(wh).toBe(0);
      });
    }
  });

  it('消費の実績は標準負荷パターンの 0.8〜1.3 倍に収まる', () => {
    for (const day of defaultScenario().days) {
      const pattern = forecastLoad(day.date);
      day.actualLoadWh.forEach((wh, slot) => {
        expect(wh).toBeGreaterThanOrEqual(at(pattern, slot) * 0.8 - 10);
        expect(wh).toBeLessThanOrEqual(at(pattern, slot) * 1.3);
      });
    }
  });

  it('初期残量は蓄電池の容量以下で、10Wh 単位', () => {
    const { initialSocWh } = defaultScenario();
    expect(initialSocWh).toBeLessThanOrEqual(BATTERY.capacityWh);
    expect(initialSocWh % 10).toBe(0);
  });
});

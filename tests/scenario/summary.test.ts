// SUM: 集計（待機と自家消費の 1 日を手計算した値と照合する）
import { describe, expect, it } from 'vitest';
import type { Mode, Summary } from '../../src/domain/types';
import { D1, makeHome, UNDER } from '../helpers/scenario';

/** 6/1 の実績=予測のデータで、コマ 0 でモードを変え、slots コマ進めたときの 6/1 の集計 */
const cache = new Map<string, Summary>();
function summaryAfter(mode: Mode | null, slots: number): Summary {
  const key = `${mode}:${slots}`;
  let summary = cache.get(key);
  if (!summary) {
    const home = makeHome(1);
    if (mode) home.updateSettings({ mode });
    home.advance(slots);
    summary = home.getDay(D1).summary;
    cache.set(key, summary);
  }
  return summary;
}

describe('SUM-01〜04 合計・電気代・節約額', () => {
  it('TC-SUM-001 [SUM-01] 待機で 12 コマ実行した電力量の合計とコマ数', () => {
    expect(summaryAfter('STANDBY', 12)).toMatchObject({
      actualSlots: 12,
      loadWh: 1800,
      pvWh: 320,
      importWh: 1580,
      exportWh: 100,
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  it('TC-SUM-003 [SUM-02][TRF-03] 待機で 1 日実行した電気代は 37 円（37240 ミリ円）', () => {
    expect(summaryAfter('STANDBY', 48)).toMatchObject({
      actualSlots: 48,
      loadWh: 14600,
      pvWh: 26700,
      importWh: 7940,
      exportWh: 20040,
      costYen: 37,
    });
  });

  it('TC-SUM-004 [SUM-02][SUM-01] 自家消費で 1 日実行した電気代は −115 円', () => {
    expect(summaryAfter('SELF_CONSUMPTION', 48)).toMatchObject({
      actualSlots: 48,
      loadWh: 14600,
      pvWh: 26700,
      importWh: 0,
      exportWh: 12740,
      chargeWh: 7300,
      dischargeWh: 7940,
      costYen: -115,
    });
  });

  it('TC-SUM-005 [SUM-03][SUM-04] 蓄電池なしの電気代 37 円、節約額 152 円', () => {
    const s = summaryAfter('SELF_CONSUMPTION', 48);
    expect(s.baselineCostYen).toBe(37);
    expect(s.savingYen).toBe(152);
  });

  it('TC-SUM-006 [SUM-03][SUM-04] 充放電しなかった日の節約額は 0 円', () => {
    const s = summaryAfter('STANDBY', 48);
    expect(s.baselineCostYen).toBe(37);
    expect(s.costYen).toBe(37);
    expect(s.savingYen).toBe(0);
  });

  it('TC-SUM-007 [SUM-03][SUM-04][NUM-02] 節約額はミリ円の差 7200 を丸めた 7 円', () => {
    const s = summaryAfter('SELF_CONSUMPTION', 3);
    expect(s).toMatchObject({ actualSlots: 3, importWh: 0, dischargeWh: 450 });
    expect(s.costYen).toBe(0);
    expect(s.baselineCostYen).toBe(7);
    expect(s.savingYen).toBe(7);
  });
});

describe('SUM-05・06 自給率と自家消費率', () => {
  it('TC-SUM-008 [SUM-05] 自給率 (1800 − 1580) ÷ 1800 = 12.2', () => {
    expect(summaryAfter('STANDBY', 12).selfSufficiencyPercent).toBe(12.2);
  });

  it('TC-SUM-009 [SUM-05] 買電がないとき自給率は 100.0', () => {
    expect(summaryAfter('SELF_CONSUMPTION', 48).selfSufficiencyPercent).toBe(100);
  });

  it('TC-SUM-012 [SUM-05][SUM-06] 待機で 1 日実行した自給率 45.6、自家消費率 24.9', () => {
    const s = summaryAfter('STANDBY', 48);
    expect(s.selfSufficiencyPercent).toBe(45.6);
    expect(s.selfConsumptionPercent).toBe(24.9);
  });

  it('TC-SUM-013 [SUM-06] 発電量が 0 のとき自家消費率は null、自給率は 0.0', () => {
    const s = summaryAfter('STANDBY', 1);
    expect(s.pvWh).toBe(0);
    expect(s.selfConsumptionPercent).toBeNull();
    expect(s.selfSufficiencyPercent).toBe(0);
  });

  it('TC-SUM-015 [SUM-06] 充電に回した発電が自家消費に数えられ、自家消費率は 52.3', () => {
    expect(summaryAfter('SELF_CONSUMPTION', 48).selfConsumptionPercent).toBe(52.3);
  });
});

describe('SUM-07 発電予測の誤差', () => {
  it('TC-SUM-016 [SUM-07] 過大 100 と過小 100 が相殺されず、200 ÷ 740 = 27.0', () => {
    const home = makeHome(1, { 0: { pv: { 11: 150, 12: 520 } } });
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(13);
    const s = home.getDay(D1).summary;
    expect(s.pvWh).toBe(740);
    expect(s.forecastErrorPercent).toBe(27);
  });

  it('TC-SUM-017 [SUM-07] 発電量が 0 のとき発電予測の誤差は null', () => {
    const s = summaryAfter(null, 10);
    expect(s.actualSlots).toBe(10);
    expect(s.pvWh).toBe(0);
    expect(s.forecastErrorPercent).toBeNull();
  });

  it('TC-SUM-018 [SUM-07] 実績が予測どおりのとき発電予測の誤差は 0.0', () => {
    const s = summaryAfter(null, 12);
    expect(s.pvWh).toBe(320);
    expect(s.forecastErrorPercent).toBe(0);
  });

  it('TC-SUM-019 [SUM-07][PLN-05] 予測の補正後も当初予測との差で求まり、1190 ÷ 2710 = 43.9', () => {
    const home = makeHome(1, { 0: { pv: { ...UNDER, 16: 690 } } });
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(17);
    const day = home.getDay(D1);
    // 前提: コマ 16 からずれ検知で補正されている
    expect(day.replans.map((r) => r.reason)).toContain('DEVIATION');
    expect(day.summary.pvWh).toBe(2710);
    expect(day.summary.forecastErrorPercent).toBe(43.9);
  });
});

describe('SUM-08 見込み電気代', () => {
  it('TC-SUM-020 [SUM-08] 実行済みコマの実績 4000 と未実行コマの計画 34840 の合計 38840 ミリ円 → 39 円', () => {
    const home = makeHome(1, { 0: { load: { 0: 250 } } });
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(1);
    const s = home.getDay(D1).summary;
    expect(s.costYen).toBe(4);
    expect(s.projectedCostYen).toBe(39);
  });

  it('TC-SUM-021 [SUM-08] すべて実行した日の見込み電気代は電気代と同じ 37 円', () => {
    const s = summaryAfter('STANDBY', 48);
    expect(s.projectedCostYen).toBe(37);
    expect(s.projectedCostYen).toBe(s.costYen);
  });
});

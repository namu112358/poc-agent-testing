// SUM: 集計（自給率・自家消費率の特異値）
import { describe, expect, it } from 'vitest';
import { summarizeActual } from '../helpers/summary';

describe('SUM-05 自給率', () => {
  it('TC-SUM-010 [SUM-05] 買電 1200 が消費 200 を上回るとき自給率は 0（負にならない）', () => {
    const s = summarizeActual({ 0: { loadWh: 200, pvWh: 0, chargeWh: 1000, importWh: 1200, socEndWh: 5900 } });
    expect(s.selfSufficiencyPercent).toBe(0);
  });

  it('TC-SUM-011 [SUM-05] 消費量が 0 のとき自給率は null', () => {
    const s = summarizeActual({ 20: { loadWh: 0, pvWh: 500, exportWh: 500 } });
    expect(s.selfSufficiencyPercent).toBeNull();
  });
});

describe('SUM-06 自家消費率', () => {
  it('TC-SUM-014 [SUM-06] 発電をすべて売電したとき自家消費率は 0.0（null ではない）', () => {
    const s = summarizeActual({ 20: { loadWh: 0, pvWh: 1000, exportWh: 1000 } });
    expect(s.selfConsumptionPercent).toBe(0);
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----
describe('追加: SUM-03・04 蓄電池なしの電気代と節約額（発電のあるコマ）', () => {
  it('TC-SUM-901 [SUM-03][SUM-04] 不足 700 のコマで 500 放電: 蓄電池なし 22 円、実際 6 円、節約額 16 円', () => {
    // コマ 34（32 円）。蓄電池なし: (1000 − 300) × 32 = 22400。実際: 買電 200 × 32 = 6400。差 16000
    const s = summarizeActual({ 34: { loadWh: 1000, pvWh: 300, dischargeWh: 500, importWh: 200, socEndWh: 4500 } });
    expect(s.costYen).toBe(6);
    expect(s.baselineCostYen).toBe(22);
    expect(s.savingYen).toBe(16);
  });

  it('TC-SUM-902 [SUM-03][SUM-04] 余剰 800 をすべて充電: 蓄電池なしは売電で −7 円、実際 0 円、節約額 −7 円', () => {
    // コマ 20。蓄電池なし: 余剰 800 × 9 = 7200 の売電（−7200）。実際は売電なしで 0。差 −7200
    const s = summarizeActual({ 20: { loadWh: 200, pvWh: 1000, chargeWh: 800, socEndWh: 5720 } });
    expect(s.costYen).toBe(0);
    expect(s.baselineCostYen).toBe(-7);
    expect(s.savingYen).toBe(-7);
  });
});

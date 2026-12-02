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

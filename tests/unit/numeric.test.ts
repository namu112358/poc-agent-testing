// NUM: 数値の扱い（円・割合の四捨五入、10 Wh 単位の切り捨て）
import { describe, expect, it } from 'vitest';
import { forecastPv } from '../../src/domain/forecast';
import { at } from '../helpers/spec';
import { summarizeActual } from '../helpers/summary';

describe('NUM-02 円への四捨五入', () => {
  it('TC-NUM-003 [NUM-02][SUM-02] 6500 ミリ円（端数ちょうど 500）は 7 円に切り上がる', () => {
    const s = summarizeActual({ 20: { loadWh: 250, importWh: 250 } });
    expect(s.costYen).toBe(7);
  });

  it('TC-NUM-004 [NUM-02][SUM-02] 6240 ミリ円（端数 500 未満）は 6 円に切り捨てられる', () => {
    const s = summarizeActual({ 20: { loadWh: 240, importWh: 240 } });
    expect(s.costYen).toBe(6);
  });

  it('TC-NUM-005 [NUM-02][SUM-02] コマごとに丸めず、合計 7200 ミリ円を丸めて 7 円', () => {
    const flow = { loadWh: 150, importWh: 150 };
    const s = summarizeActual({ 0: flow, 1: flow, 2: flow });
    expect(s.costYen).toBe(7);
    expect(s.actualSlots).toBe(3);
  });

  it('TC-NUM-006 [NUM-02][SUM-02] −4410 ミリ円は −4 円', () => {
    const s = summarizeActual({ 20: { pvWh: 490, exportWh: 490 } });
    expect(s.costYen).toBe(-4);
  });

  it('TC-NUM-007 [NUM-02][SUM-02] −4590 ミリ円は −5 円', () => {
    const s = summarizeActual({ 20: { pvWh: 510, exportWh: 510 } });
    expect(s.costYen).toBe(-5);
  });
});

describe('NUM-03 割合の小数第 1 位への四捨五入', () => {
  it('TC-NUM-009 [NUM-03][SUM-05] 0.35 は 0.4（浮動小数点で 0.3 にならない）', () => {
    const s = summarizeActual({ 20: { loadWh: 20000, importWh: 19930 } });
    expect(s.selfSufficiencyPercent).toBe(0.4);
  });

  it('TC-NUM-010 [NUM-03][SUM-05] 33.33… は 33.3', () => {
    const s = summarizeActual({ 20: { loadWh: 300, importWh: 200 } });
    expect(s.selfSufficiencyPercent).toBe(33.3);
  });

  it('TC-NUM-011 [NUM-03][SUM-05] 66.66… は 66.7', () => {
    const s = summarizeActual({ 20: { loadWh: 300, importWh: 100 } });
    expect(s.selfSufficiencyPercent).toBe(66.7);
  });
});

describe('NUM-04 10 Wh 単位の切り捨て', () => {
  const sunny = forecastPv({ am: 'SUNNY', pm: 'SUNNY' });

  it('TC-NUM-012 [NUM-04][FCT-03] 晴のコマ 10 は 75 → 70 Wh（四捨五入の 80 ではない）', () => {
    expect(at(sunny, 10)).toBe(70);
  });

  it('TC-NUM-013 [NUM-04][FCT-03] 晴のコマ 16 は 1000 Wh のまま', () => {
    expect(at(sunny, 16)).toBe(1000);
  });
});

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { costMilliYen } from '../src/domain/control';
import { milliToYen, round1, summarize } from '../src/domain/summary';
import type { SummaryInput } from '../src/domain/summary';
import type { Flow } from '../src/domain/types';
import { makeFlow, sum } from './helpers';

function summaryInput(partial: Partial<SummaryInput> & Pick<SummaryInput, 'actual'>): SummaryInput {
  const slots = partial.actual.length;
  return {
    plan: Array<Flow | null>(slots).fill(null),
    pvOriginalWh: Array<number>(slots).fill(0),
    prices: Array<number>(slots).fill(20),
    sellPrice: 9,
    projectable: true,
    ...partial,
  };
}

describe('round1', () => {
  it.each([
    [0, 0],
    [12.34, 12.3],
    [12.35, 12.4],
    [66.666, 66.7],
    [99.95, 100],
    [100, 100],
  ])('round1(%d) = %d', (value, expected) => {
    expect(round1(value)).toBe(expected);
  });
});

describe('milliToYen', () => {
  it.each([
    [0, 0],
    [499, 0],
    [500, 1],
    [1_000, 1],
    [1_499, 1],
    [1_500, 2],
    [123_456, 123],
    [-1_400, -1],
    [-1_600, -2],
  ])('%d ミリ円は %d 円', (milli, yen) => {
    expect(milliToYen(milli)).toBe(yen);
  });
});

describe('summarize', () => {
  it('実績がない日は合計 0、比率は null', () => {
    const summary = summarize(summaryInput({ actual: [null, null, null] }));
    expect(summary).toEqual({
      loadWh: 0,
      pvWh: 0,
      importWh: 0,
      exportWh: 0,
      chargeWh: 0,
      dischargeWh: 0,
      actualSlots: 0,
      costYen: 0,
      baselineCostYen: 0,
      savingYen: 0,
      selfSufficiencyPercent: null,
      selfConsumptionPercent: null,
      forecastErrorPercent: null,
      projectedCostYen: 0,
    });
  });

  it('コマが 1 つもなくても集計できる', () => {
    const summary = summarize(summaryInput({ actual: [] }));
    expect(summary.actualSlots).toBe(0);
    expect(summary.costYen).toBe(0);
  });

  it('実績のあるコマを集計する', () => {
    const summary = summarize({
      actual: [
        makeFlow({ loadWh: 500, dischargeWh: 200, importWh: 300, socEndWh: 800 }),
        makeFlow({ loadWh: 100, pvWh: 600, chargeWh: 300, exportWh: 200, socEndWh: 1_070 }),
        null,
      ],
      plan: [
        makeFlow({ importWh: 9_999 }), // 実績のあるコマの計画は見込みに含めない
        null,
        makeFlow({ loadWh: 400, importWh: 400 }),
      ],
      pvOriginalWh: [0, 500, 100],
      prices: [20, 30, 10],
      sellPrice: 9,
      projectable: true,
    });
    expect(summary).toEqual({
      loadWh: 600,
      pvWh: 600,
      importWh: 300,
      exportWh: 200,
      chargeWh: 300,
      dischargeWh: 200,
      actualSlots: 2,
      // 300 × 20 − 200 × 9 = 4200 ミリ円
      costYen: 4,
      // 蓄電池なし: 500 × 20 − 500 × 9 = 5500 ミリ円
      baselineCostYen: 6,
      // 5500 − 4200 = 1300 ミリ円
      savingYen: 1,
      // (600 − 300) ÷ 600
      selfSufficiencyPercent: 50,
      // (600 − 200) ÷ 600
      selfConsumptionPercent: 66.7,
      // (|0 − 0| + |500 − 600|) ÷ 600
      forecastErrorPercent: 16.7,
      // 4200 + 400 × 10 = 8200 ミリ円
      projectedCostYen: 8,
    });
  });

  it('projectable が false なら見込み電気代は null', () => {
    const summary = summarize(
      summaryInput({ actual: [null], plan: [makeFlow({ importWh: 1_000 })], projectable: false }),
    );
    expect(summary.projectedCostYen).toBeNull();
  });

  it('見込み電気代は、実績のコストに残りコマの計画のコストを足したもの', () => {
    const summary = summarize(
      summaryInput({
        actual: [makeFlow({ loadWh: 1_000, importWh: 1_000 }), null, null, null],
        plan: [null, makeFlow({ importWh: 500 }), makeFlow({ exportWh: 1_000 }), null],
        prices: [10, 20, 30, 40],
      }),
    );
    // 1000 × 10 + 500 × 20 − 1000 × 9 = 11000 ミリ円
    expect(summary.costYen).toBe(10);
    expect(summary.projectedCostYen).toBe(11);
  });

  it('全コマが実績なら見込み電気代は実績の電気代と同じ', () => {
    const flows = [makeFlow({ loadWh: 700, importWh: 700 }), makeFlow({ loadWh: 800, importWh: 800 })];
    const summary = summarize(summaryInput({ actual: flows, plan: flows.map(() => makeFlow({ importWh: 5_000 })) }));
    expect(summary.projectedCostYen).toBe(summary.costYen);
  });

  it('売電が多ければ電気代は負になる', () => {
    const summary = summarize(summaryInput({ actual: [makeFlow({ pvWh: 2_000, exportWh: 2_000 })] }));
    expect(summary.costYen).toBe(-18);
    expect(summary.baselineCostYen).toBe(-18);
    expect(summary.savingYen).toBe(0);
  });

  it('蓄電池なしの基準コストは、不足をすべて買電・余剰をすべて売電した場合', () => {
    const summary = summarize(
      summaryInput({
        actual: [
          makeFlow({ loadWh: 1_000, dischargeWh: 1_000 }), // 蓄電池で全量を賄った
          makeFlow({ loadWh: 0, pvWh: 1_000, chargeWh: 1_000 }), // 余剰を全量充電した
        ],
        prices: [30, 20],
      }),
    );
    expect(summary.costYen).toBe(0);
    // 1000 × 30 − 1000 × 9 = 21000 ミリ円
    expect(summary.baselineCostYen).toBe(21);
    expect(summary.savingYen).toBe(21);
  });

  it('消費が 0 なら自給率は null、発電が 0 なら自家消費率と予測誤差は null', () => {
    const noLoad = summarize(summaryInput({ actual: [makeFlow({ pvWh: 500, exportWh: 500 })], pvOriginalWh: [400] }));
    expect(noLoad.selfSufficiencyPercent).toBeNull();
    expect(noLoad.selfConsumptionPercent).toBe(0);
    expect(noLoad.forecastErrorPercent).toBe(20);

    const noPv = summarize(summaryInput({ actual: [makeFlow({ loadWh: 500, importWh: 500 })], pvOriginalWh: [400] }));
    expect(noPv.selfSufficiencyPercent).toBe(0);
    expect(noPv.selfConsumptionPercent).toBeNull();
    expect(noPv.forecastErrorPercent).toBeNull();
  });

  it('買電なしなら自給率 100%、売電なしなら自家消費率 100%', () => {
    const summary = summarize(summaryInput({ actual: [makeFlow({ loadWh: 500, pvWh: 500 })], pvOriginalWh: [500] }));
    expect(summary.selfSufficiencyPercent).toBe(100);
    expect(summary.selfConsumptionPercent).toBe(100);
    expect(summary.forecastErrorPercent).toBe(0);
  });

  it('予測誤差は当初予測との差の絶対値で、過大・過小が相殺されない', () => {
    const summary = summarize(
      summaryInput({
        actual: [makeFlow({ pvWh: 500, exportWh: 500 }), makeFlow({ pvWh: 500, exportWh: 500 })],
        pvOriginalWh: [300, 700],
      }),
    );
    expect(summary.forecastErrorPercent).toBe(40);
  });

  it('予測誤差は実績のないコマを含めない', () => {
    const summary = summarize(
      summaryInput({ actual: [makeFlow({ pvWh: 500, exportWh: 500 }), null], pvOriginalWh: [500, 900] }),
    );
    expect(summary.forecastErrorPercent).toBe(0);
  });

  it('合計は実績コマの単純合計で、節約額は基準コストとの差', () => {
    const slotArb = fc.option(
      fc.record({
        loadWh: fc.integer({ min: 0, max: 300 }).map((n) => n * 10),
        pvWh: fc.integer({ min: 0, max: 250 }).map((n) => n * 10),
        battery: fc.integer({ min: -15, max: 15 }).map((n) => n * 100),
        price: fc.constantFrom(16, 26, 32),
        pvOriginalWh: fc.integer({ min: 0, max: 250 }).map((n) => n * 10),
      }),
      { nil: null },
    );
    fc.assert(
      fc.property(fc.array(slotArb, { maxLength: 48 }), fc.boolean(), (slots, projectable) => {
        const actual = slots.map((s) => {
          if (s === null) return null;
          const chargeWh = Math.max(0, s.battery);
          const dischargeWh = Math.max(0, -s.battery);
          const net = s.loadWh - s.pvWh + chargeWh - dischargeWh;
          return makeFlow({
            loadWh: s.loadWh,
            pvWh: s.pvWh,
            chargeWh,
            dischargeWh,
            importWh: Math.max(0, net),
            exportWh: Math.max(0, -net),
          });
        });
        const prices = slots.map((s) => s?.price ?? 20);
        const summary = summarize({
          actual,
          plan: slots.map(() => null),
          pvOriginalWh: slots.map((s) => s?.pvOriginalWh ?? 0),
          prices,
          sellPrice: 9,
          projectable,
        });
        const flows = actual.filter((f): f is Flow => f !== null);
        expect(summary.actualSlots).toBe(flows.length);
        for (const key of ['loadWh', 'pvWh', 'importWh', 'exportWh', 'chargeWh', 'dischargeWh'] as const) {
          expect(summary[key]).toBe(sum(flows.map((f) => f[key])));
        }
        let cost = 0;
        let baseline = 0;
        actual.forEach((f, i) => {
          if (f === null) return;
          cost += costMilliYen(f.importWh, f.exportWh, prices[i] as number, 9);
          const net = f.loadWh - f.pvWh;
          baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), prices[i] as number, 9);
        });
        expect(summary.costYen).toBe(milliToYen(cost));
        expect(summary.baselineCostYen).toBe(milliToYen(baseline));
        expect(summary.savingYen).toBe(milliToYen(baseline - cost));
        expect(summary.projectedCostYen).toBe(projectable ? milliToYen(cost) : null);
        expect(summary.selfSufficiencyPercent === null).toBe(summary.loadWh === 0);
        expect(summary.selfConsumptionPercent === null).toBe(summary.pvWh === 0);
        expect(summary.forecastErrorPercent === null).toBe(summary.pvWh === 0);
        if (summary.selfConsumptionPercent !== null) {
          expect(summary.selfConsumptionPercent).toBeLessThanOrEqual(100);
        }
        if (summary.selfSufficiencyPercent !== null) {
          expect(summary.selfSufficiencyPercent).toBeLessThanOrEqual(100);
        }
      }),
    );
  });
});

// OPT: 最適化の判定基準（制約の充足、総当たりとの一致、大小関係）
//
// 48 コマの最小コストの計画は手計算できないので、計画の中身を固定値と比べない。
// 48 コマの最適化は 1 回あたり十数 ms かかるため、固定 seed で作った入力に対する計画を
// 1 度だけ求め、TC-OPT-016〜018・022 はその結果を共有する。
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BATTERY, SELL_PRICE } from '../../src/domain/config';
import { optimize, planSlots, totalCostMilliYen } from '../../src/domain/optimizer';
import type { Flow } from '../../src/domain/types';
import { bruteForce } from '../helpers/brute';
import { at, CAPACITY_WH, MAX_CHARGE_WH, MAX_DISCHARGE_WH, SPEC_PRICES, specCost, specGrid, specPrice, sum } from '../helpers/spec';

const SEED = 20260602;

const wh = (maxUnits: number, unit: number, length: number) =>
  fc
    .array(fc.integer({ min: 0, max: maxUnits }), { minLength: length, maxLength: length })
    .map((v) => v.map((x) => x * unit));

interface Input {
  loadWh: number[];
  pvWh: number[];
  prices: number[];
  initialSocWh: number;
  reserveWh: number;
}

function run(input: Input): Flow[] {
  return optimize({ ...input, sellPrice: SELL_PRICE, battery: BATTERY });
}

/** 計画の買電・売電から、仕様の式（TRF-03）でコスト合計を求める */
function costOf(flows: Flow[], prices: number[]): number {
  return sum(flows.map((f, i) => specCost(f.importWh, f.exportWh, at(prices, i))));
}

// ランダムな 48 コマの予測（消費 0〜3000、発電 0〜2500、10 Wh 単位）、開始残量 0〜10000、確保量 0〜5000
const dayArb: fc.Arbitrary<Input> = fc.record({
  loadWh: wh(300, 10, 48),
  pvWh: wh(250, 10, 48),
  prices: fc.constant(SPEC_PRICES),
  initialSocWh: fc.integer({ min: 0, max: 1000 }).map((x) => x * 10),
  reserveWh: fc.integer({ min: 0, max: 50 }).map((x) => x * 100),
});

const DAY_RUNS = 60;
let dayPlans: { input: Input; flows: Flow[] }[] | null = null;
function plans() {
  dayPlans ??= fc.sample(dayArb, { seed: SEED, numRuns: DAY_RUNS }).map((input) => ({ input, flows: run(input) }));
  return dayPlans;
}

describe('計画の形と制約（48 コマのランダム入力）', () => {
  it('TC-OPT-016 [OPT-05][FLW-01][FLW-03] 計画の各コマが 5 項目を持ち、互いに整合する', () => {
    for (const { input, flows } of plans()) {
      expect(flows).toHaveLength(48);
      let soc = input.initialSocWh;
      flows.forEach((f, i) => {
        for (const value of [f.chargeWh, f.dischargeWh, f.importWh, f.exportWh, f.socEndWh]) {
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
        }
        expect(f.loadWh).toBe(input.loadWh[i]);
        expect(f.pvWh).toBe(input.pvWh[i]);
        expect({ importWh: f.importWh, exportWh: f.exportWh }).toEqual(
          specGrid(at(input.loadWh, i), at(input.pvWh, i), f.chargeWh, f.dischargeWh),
        );
        soc = soc + (f.chargeWh * 90) / 100 - f.dischargeWh;
        expect(f.socEndWh).toBe(soc);
      });
      expect(totalCostMilliYen(flows, input.prices, SELL_PRICE)).toBe(costOf(flows, input.prices));
    }
  });

  it('TC-OPT-017 [OPT-03][EQP-02][EQP-03][EQP-05][FLW-04][SET-03][SET-04] 計画がどんな入力でも制約をすべて満たす', () => {
    for (const { input, flows } of plans()) {
      let socStart = input.initialSocWh;
      flows.forEach((f, i) => {
        expect(f.socEndWh).toBeGreaterThanOrEqual(0);
        expect(f.socEndWh).toBeLessThanOrEqual(CAPACITY_WH);
        expect(f.chargeWh).toBeLessThanOrEqual(MAX_CHARGE_WH);
        expect(f.dischargeWh).toBeLessThanOrEqual(MAX_DISCHARGE_WH);
        expect(f.chargeWh > 0 && f.dischargeWh > 0).toBe(false);
        expect(f.dischargeWh).toBeLessThanOrEqual(Math.max(at(input.loadWh, i) - at(input.pvWh, i), 0));
        if (f.dischargeWh > 0) expect(f.socEndWh).toBeGreaterThanOrEqual(input.reserveWh);
        if (socStart < input.reserveWh) expect(f.dischargeWh).toBe(0);
        socStart = f.socEndWh;
      });
    }
  });

  it('TC-OPT-018 [OPT-02] 計画の充電量と放電量がすべて 100 Wh 単位', () => {
    for (const { flows } of plans()) {
      for (const f of flows) {
        expect(f.chargeWh % 100).toBe(0);
        expect(f.dischargeWh % 100).toBe(0);
      }
    }
  });

  it('TC-OPT-022 [OPT-01][CTL-02] 最適化の計画のコストが、何もしない場合より悪くならない', () => {
    for (const { input, flows } of plans()) {
      const idle = sum(
        input.loadWh.map((load, i) => {
          const grid = specGrid(load, at(input.pvWh, i), 0, 0);
          return specCost(grid.importWh, grid.exportWh, at(input.prices, i));
        }),
      );
      expect(costOf(flows, input.prices)).toBeLessThanOrEqual(idle);
      // 待機モードの見込みは、この「何もしない」計画と同じコストになる（PLN-08、CTL-02）
      const standby = planSlots('STANDBY', { ...input, sellPrice: SELL_PRICE, battery: BATTERY });
      expect(costOf(standby, input.prices)).toBe(idle);
    }
  });
});

describe('総当たりとの比較（3 コマのランダム入力）', () => {
  // 連続する 3 コマ（開始コマはランダム）。消費 0〜2000、発電 0〜2000（10 Wh 単位）
  const smallArb: fc.Arbitrary<Input> = fc
    .record({
      from: fc.integer({ min: 0, max: 45 }),
      loadWh: wh(200, 10, 3),
      pvWh: wh(200, 10, 3),
      initialSocWh: fc.integer({ min: 0, max: 1000 }).map((x) => x * 10),
      reserveWh: fc.integer({ min: 0, max: 50 }).map((x) => x * 100),
    })
    .map(({ from, ...rest }) => ({ ...rest, prices: [0, 1, 2].map((i) => specPrice(from + i)) }));

  // TC-OPT-019・020 は同じ 200 組を使う
  let cases: { flows: Flow[]; input: Input; brute: ReturnType<typeof bruteForce> }[] | null = null;
  function smallCases() {
    cases ??= fc
      .sample(smallArb, { seed: SEED, numRuns: 200 })
      .map((input) => ({ input, flows: run(input), brute: bruteForce(input) }));
    return cases;
  }

  it('TC-OPT-019 [OPT-01] 計画のコスト合計が全組合せの最小値と一致する', () => {
    expect(smallCases()).toHaveLength(200);
    for (const { input, flows, brute } of smallCases()) {
      expect(flows).toHaveLength(3);
      expect(costOf(flows, input.prices)).toBe(brute.cost);
    }
  });

  it('TC-OPT-020 [OPT-04] 同コストの計画のうち充放電の総量が最小である', () => {
    for (const { flows, brute } of smallCases()) {
      expect(sum(flows.map((f) => f.chargeWh + f.dischargeWh))).toBe(brute.throughput);
    }
  });
});

describe('大小関係', () => {
  it('TC-OPT-021 [OPT-01][SET-03] 停電時用の残量を下げても計画のコストが悪くならない', () => {
    fc.assert(
      fc.property(
        dayArb,
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        (input, percent, drop) => {
          const r1 = percent * 100;
          const r2 = Math.max(percent - drop, 0) * 100;
          const high = costOf(run({ ...input, reserveWh: r1 }), input.prices);
          const low = costOf(run({ ...input, reserveWh: r2 }), input.prices);
          expect(low).toBeLessThanOrEqual(high);
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });

  it('TC-OPT-023 [OPT-01][CTL-04] 100 Wh 単位の入力で、最適化のコストが自家消費の見込みより悪くならない', () => {
    // 消費予測は 100 の倍数、発電予測 0、開始残量と確保量も 100 の倍数（質問票 Q4）
    const arb: fc.Arbitrary<Input> = fc.record({
      loadWh: wh(30, 100, 48),
      pvWh: fc.constant(Array<number>(48).fill(0)),
      prices: fc.constant(SPEC_PRICES),
      initialSocWh: fc.integer({ min: 0, max: 100 }).map((x) => x * 100),
      reserveWh: fc.integer({ min: 0, max: 50 }).map((x) => x * 100),
    });
    fc.assert(
      fc.property(arb, (input) => {
        // 自家消費の見込みを、CTL-04 を予測に順に適用して求める（発電 0 なので充電はない）
        let soc = input.initialSocWh;
        let selfCost = 0;
        input.loadWh.forEach((load, i) => {
          const discharge = Math.min(load, MAX_DISCHARGE_WH, Math.max(soc - input.reserveWh, 0));
          soc -= discharge;
          selfCost += (load - discharge) * at(input.prices, i);
        });
        const optimized = costOf(run(input), input.prices);
        expect(optimized).toBeLessThanOrEqual(selfCost);
        // 実装の自家消費の見込み（PLN-08）も、手で求めたコストと一致する
        const self = planSlots('SELF_CONSUMPTION', { ...input, sellPrice: SELL_PRICE, battery: BATTERY });
        expect(costOf(self, input.prices)).toBe(selfCost);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});

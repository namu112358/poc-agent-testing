// OPT: 最適化（手で全候補を列挙できる 1〜2 コマの入力）
// 期待値はテスト設計の手計算による。加えて、総当たり（tests/helpers/brute.ts）の最小コストとも照合する。
import { describe, expect, it } from 'vitest';
import { BATTERY, SELL_PRICE } from '../../src/domain/config';
import fc from 'fast-check';
import { optimize, planSlots, totalCostMilliYen } from '../../src/domain/optimizer';
import type { Flow } from '../../src/domain/types';
import { bruteForce } from '../helpers/brute';
import { at, specGrid, specPrice, sum } from '../helpers/spec';

interface Case {
  /** 対象の最初のコマ（単価を決める） */
  from: number;
  loadWh: number[];
  pvWh?: number[];
  socWh: number;
  reserveWh: number;
  /** 買電単価を直接指定する（省略時は from からの時間帯別単価） */
  prices?: number[];
  /** 総当たりとの照合を省く（コマ数が多く列挙に時間がかかる入力） */
  skipBrute?: boolean;
}

function plan(c: Case): { flows: Flow[]; cost: number; prices: number[] } {
  const prices = c.prices ?? c.loadWh.map((_, i) => specPrice(c.from + i));
  const pvWh = c.pvWh ?? c.loadWh.map(() => 0);
  const flows = optimize({
    loadWh: c.loadWh,
    pvWh,
    prices,
    sellPrice: SELL_PRICE,
    initialSocWh: c.socWh,
    reserveWh: c.reserveWh,
    battery: BATTERY,
  });
  expect(flows).toHaveLength(c.loadWh.length);
  // 総当たりの最小コストとの一致（OPT-01）
  const cost = totalCostMilliYen(flows, prices, SELL_PRICE);
  if (!c.skipBrute) {
    const brute = bruteForce({ loadWh: c.loadWh, pvWh, prices, initialSocWh: c.socWh, reserveWh: c.reserveWh });
    expect(cost).toBe(brute.cost);
    expect(sum(flows.map((f) => f.chargeWh + f.dischargeWh))).toBe(brute.throughput);
  }
  // 計画のコストを、計画の買電・売電から独立に求めた値とも照合する（TRF-03）
  expect(cost).toBe(sum(flows.map((f, i) => f.importWh * at(prices, i) - f.exportWh * 9)));
  return { flows, cost, prices };
}

describe('OPT-01・04 コスト最小の計画', () => {
  it('TC-OPT-001 [OPT-01][OPT-03][OPT-05] 安いコマ 13 で 1000 充電し、高いコマ 14 で 900 放電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 900], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1000, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-002 [OPT-04] コストが同じ 3200 なら充放電しない計画を選ぶ', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 100], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 100, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(3200);
  });

  it('TC-OPT-003 [OPT-01][OPT-02] 放電 200 のために効率を見込んで 300 充電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 200], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 300, dischargeWh: 0, importWh: 300, socEndWh: 2270 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 200, importWh: 0, socEndWh: 2070 });
    expect(cost).toBe(4800);
  });

  it('TC-OPT-004 [OPT-01] 使える残量 500 を単価の高いコマ 14 で放電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [500, 500], socWh: 2500, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, socEndWh: 2500 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 0, socEndWh: 2000 });
    expect(cost).toBe(8000);
  });

  it('TC-OPT-005 [OPT-01][OPT-04] 高いコマ 45 で充電して安いコマ 46 で放電する計画を立てない', () => {
    const { flows, cost } = plan({ from: 45, loadWh: [0, 900], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, socEndWh: 2000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 900, socEndWh: 2000 });
    expect(cost).toBe(14400);
  });

  it('TC-OPT-011 [OPT-01][OPT-03] 余剰 1000 を売らずに充電し、高いコマ 34 で 900 放電する', () => {
    const { flows, cost } = plan({ from: 33, loadWh: [0, 900], pvWh: [1000, 0], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(0);
  });
});

describe('OPT-03 制約（確保量・上限・容量）', () => {
  it('TC-OPT-006 [OPT-03][SET-03] 残量が確保量ちょうどのとき放電を計画しない', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-007 [OPT-03][SET-03] 確保量を上回る 100 だけ放電を計画する', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2100, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 400, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(12800);
  });

  it('TC-OPT-008 [OPT-03][SET-03] 確保量 0 なら不足 500 をすべて放電する', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2000, reserveWh: 0 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 0, exportWh: 0, socEndWh: 1500 });
    expect(cost).toBe(0);
  });

  it('TC-OPT-009 [OPT-03][SET-04] 開始残量が確保量未満のとき放電も強制充電も計画しない', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 1000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 1000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-010 [OPT-03][SET-03][SET-04] 確保量未満からは充電しても得にならず、何もしない', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 900], socWh: 1000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, socEndWh: 1000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 900, socEndWh: 1000 });
    expect(cost).toBe(28800);
  });

  it('TC-OPT-013 [OPT-02][FLW-04] 不足 150 に対する放電は 100（200 は不足を超える）', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [150], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 50, exportWh: 0, socEndWh: 4900 });
    expect(cost).toBe(1600);
  });

  it('TC-OPT-014 [OPT-03][EQP-03] 不足 2000 でも放電は 1500 まで', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [2000], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 1500, importWh: 500, exportWh: 0, socEndWh: 3500 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-015 [OPT-03][EQP-02][CTL-01] 充電は容量までの 100 に制限され、放電の合計は 5000', () => {
    const { flows, cost } = plan({
      from: 13,
      loadWh: [0, 1500, 1500, 1500, 1500, 1500, 1500],
      socWh: 9910,
      reserveWh: 5000,
      skipBrute: true,
    });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 100, dischargeWh: 0, importWh: 100, socEndWh: 10000 });
    // 放電の配分は質問票 Q3 のため問わない
    expect(sum(flows.slice(1).map((f) => f.dischargeWh))).toBe(5000);
    expect(sum(flows.slice(1).map((f) => f.chargeWh))).toBe(0);
    expect(at(flows, 6).socEndWh).toBe(5000);
    expect(cost).toBe(129600);
  });
});

describe('OPT-06 対象期間の終了時の残量', () => {
  it('TC-OPT-012 [OPT-06] 最後のコマ 47 でも残量を残そうとせず 700 放電する', () => {
    const { flows, cost } = plan({ from: 47, loadWh: [700], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 700, importWh: 0, exportWh: 0, socEndWh: 4300 });
    expect(cost).toBe(0);
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----

describe('追加: OPT-03 制約の境界', () => {
  it('TC-OPT-901 [OPT-03][FLW-04] 発電があるコマの放電は不足 200（消費 500 − 発電 300）までで、売電にならない', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], pvWh: [300], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 200, importWh: 0, exportWh: 0, socEndWh: 4800 });
    expect(cost).toBe(0);
  });

  it('TC-OPT-902 [OPT-03][EQP-03] 充電は上限ちょうどの 1500 まで計画でき、それを超えない', () => {
    // 1500 充電 → 1350 蓄電 → 1300 放電、残り 200 を買電。1500 × 16 + 200 × 32 = 30400
    // 1400 充電（1260 → 1200 放電、300 買電）は 22400 + 9600 = 32000 で劣る
    const { flows, cost } = plan({ from: 13, loadWh: [0, 1500], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1500, dischargeWh: 0, importWh: 1500, exportWh: 0, socEndWh: 3350 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 1300, importWh: 200, exportWh: 0, socEndWh: 2050 });
    expect(cost).toBe(30400);
  });

  it.each([
    ['TC-OPT-903', 9920],
    ['TC-OPT-904', 10000],
  ])('%s [OPT-03][EQP-02] 残量 %i（受入可能量 0）からは、後のコマが高くても充電を計画しない', (_id, soc) => {
    // コマ 14 の不足 3000 のうち放電できるのは上限の 1500。残り 1500 × 32 = 48000
    const { flows, cost } = plan({ from: 13, loadWh: [0, 3000], socWh: soc, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: soc });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 1500, importWh: 1500, exportWh: 0, socEndWh: soc - 1500 });
    expect(cost).toBe(48000);
  });
});

describe('追加: OPT-01 コスト最小（残量 0 の経由、売電との比較）', () => {
  it('TC-OPT-905 [OPT-01][OPT-03] 残量を 0 まで使い切ったあと、安いコマで充電し直す', () => {
    // 単価 32・16・32。500 放電 → 1000 充電（900 蓄電）→ 900 放電で 16000。
    // 500 を最後まで残す計画は 16000 + 8000 = 24000 で劣る
    const { flows, cost } = plan({ from: 0, prices: [32, 16, 32], loadWh: [500, 0, 900], socWh: 500, reserveWh: 0 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 0, socEndWh: 0 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1000, socEndWh: 900 });
    expect(at(flows, 2)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, socEndWh: 0 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-906 [OPT-01][TRF-02][TRF-03] 余剰の価値は売電単価 9 で測る: 後のコマが 16 円でも売らずに充電する', () => {
    // コマ 45（32 円）に余剰 1000、コマ 46（16 円）に不足 900。
    // 充電すると売電 9000 を失うが買電 14400 を避けられる（コスト 0）。充電しないと −9000 + 14400 = 5400
    const { flows, cost } = plan({ from: 45, loadWh: [0, 900], pvWh: [1000, 0], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(0);
  });

  it('TC-OPT-907 [OPT-01][TRF-02][TRF-03] 余剰を充電しても得にならないときは売電する', () => {
    // 不足 100 のために 200 充電すると売電 1800 を失い、避けられる買電は 1600。充電しないほうが安い（−9000 + 1600）
    const { flows, cost } = plan({ from: 45, loadWh: [0, 100], pvWh: [1000, 0], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 1000, socEndWh: 2000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 100, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(-7400);
  });
});

describe('追加: PLN-08 運転モードごとの計画', () => {
  const input = (loadWh: number[], pvWh: number[], prices: number[], socWh: number) => ({
    loadWh,
    pvWh,
    prices,
    sellPrice: SELL_PRICE,
    initialSocWh: socWh,
    reserveWh: 2000,
    battery: BATTERY,
  });

  it('TC-OPT-908 [OPT-01][PLN-08] 最適化モードの計画は最小コストの計画（TC-OPT-001 と同じ入力で 1000 充電・900 放電）', () => {
    const flows = planSlots('OPTIMIZED', input([0, 900], [0, 0], [16, 32], 2000));
    expect(flows).toHaveLength(2);
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1000, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
  });

  it('TC-OPT-909 [PLN-08][CTL-03][CTL-04][OPT-05] 自家消費モードの計画は対象コマと同じ数で、CTL-03・04 を順に適用した値', () => {
    // 余剰 990 → 900 充電・90 売電（残量 5810）、不足 500 → 500 放電（5310）、過不足なし → 何もしない
    const flows = planSlots('SELF_CONSUMPTION', input([200, 500, 300], [1190, 0, 300], [26, 26, 26], 5000));
    expect(flows).toHaveLength(3);
    expect(at(flows, 0)).toMatchObject({ loadWh: 200, pvWh: 1190, chargeWh: 900, dischargeWh: 0, importWh: 0, exportWh: 90, socEndWh: 5810 });
    expect(at(flows, 1)).toMatchObject({ loadWh: 500, pvWh: 0, chargeWh: 0, dischargeWh: 500, importWh: 0, exportWh: 0, socEndWh: 5310 });
    expect(at(flows, 2)).toMatchObject({ loadWh: 300, pvWh: 300, chargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 5310 });
    // 放電量は符号を問わず数値で比べる（TC-CTL-015 と同じ扱い）
    expect(at(flows, 2).dischargeWh + 0).toBe(0);
  });

  it('TC-OPT-910 [PLN-08][CTL-02][OPT-05] 待機モードの計画は対象コマと同じ数で、充放電がない', () => {
    const flows = planSlots('STANDBY', input([200, 500, 300], [1190, 0, 300], [26, 26, 26], 5000));
    expect(flows).toHaveLength(3);
    expect(flows.map((f) => [f.chargeWh, f.dischargeWh, f.importWh, f.exportWh, f.socEndWh])).toEqual([
      [0, 0, 0, 990, 5000],
      [0, 0, 500, 0, 5000],
      [0, 0, 0, 0, 5000],
    ]);
  });
});

describe('追加: 小さな蓄電池での総当たりとの比較（ミューテーションテストでも実行できる大きさ）', () => {
  // tests/property/ の総当たり（TC-OPT-019・020）は実寸の蓄電池で時間がかかり、ミューテーションの判定から外れている。
  // ここでは容量 500 Wh・充放電の上限 300 Wh・4 コマにして、1 組あたり高々 7^4 通りの列挙で同じ判定をする。
  const SMALL = { capacityWh: 500, maxChargeWh: 300, maxDischargeWh: 300, chargeEfficiencyPercent: 90 };
  const tens = (max: number) => fc.integer({ min: 0, max: max / 10 }).map((x) => x * 10);
  const arb = fc.record({
    loadWh: fc.array(tens(400), { minLength: 4, maxLength: 4 }),
    pvWh: fc.array(tens(400), { minLength: 4, maxLength: 4 }),
    // 単価は仕様書の 3 種（TRF-01）。安い → 高い、高い → 安いの両方が出るよう、並びは時間帯の順に限らない
    prices: fc.array(fc.constantFrom(16, 26, 32), { minLength: 4, maxLength: 4 }),
    initialSocWh: tens(500),
    reserveWh: fc.constantFrom(0, 100, 250),
  });
  const sample = () => fc.sample(arb, { seed: 20260602, numRuns: 300 });

  // 各ケースが自分で計画を求める（結果を共有すると、ミューテーションテストがどのテストの検証かを見分けられない）
  function smallCases() {
    return sample().map((input) => ({
      input,
      flows: optimize({ ...input, sellPrice: SELL_PRICE, battery: SMALL }),
      brute: bruteForce(input, SMALL),
    }));
  }
  const costOf = (flows: Flow[], prices: number[]) => sum(flows.map((f, i) => f.importWh * at(prices, i) - f.exportWh * 9));

  it('TC-OPT-911 [OPT-01] 300 組の入力で、計画のコスト合計が全組合せの最小値と一致する', () => {
    const all = smallCases();
    expect(all).toHaveLength(300);
    for (const { input, flows, brute } of all) {
      expect(flows).toHaveLength(4);
      expect(costOf(flows, input.prices)).toBe(brute.cost);
    }
  });

  it('TC-OPT-912 [OPT-04] 300 組の入力で、同コストの計画のうち充放電の総量が最小である', () => {
    for (const { flows, brute } of smallCases()) {
      expect(sum(flows.map((f) => f.chargeWh + f.dischargeWh))).toBe(brute.throughput);
    }
  });

  it('TC-OPT-913 [OPT-02][OPT-03][OPT-05][FLW-01][FLW-03][FLW-04] 300 組の計画が制約を満たし、買電・売電・残量が式どおり', () => {
    for (const { input, flows } of smallCases()) {
      let soc = input.initialSocWh;
      flows.forEach((f, i) => {
        const load = at(input.loadWh, i);
        const pv = at(input.pvWh, i);
        expect(f.chargeWh % 100).toBe(0);
        expect(f.dischargeWh % 100).toBe(0);
        expect(f.chargeWh).toBeGreaterThanOrEqual(0);
        expect(f.dischargeWh).toBeGreaterThanOrEqual(0);
        expect(f.chargeWh).toBeLessThanOrEqual(SMALL.maxChargeWh);
        expect(f.dischargeWh).toBeLessThanOrEqual(SMALL.maxDischargeWh);
        expect(f.chargeWh > 0 && f.dischargeWh > 0).toBe(false);
        expect(f.dischargeWh).toBeLessThanOrEqual(Math.max(load - pv, 0));
        if (soc < input.reserveWh) expect(f.dischargeWh).toBe(0);
        expect({ importWh: f.importWh, exportWh: f.exportWh }).toEqual(specGrid(load, pv, f.chargeWh, f.dischargeWh));
        soc = soc + (f.chargeWh * 90) / 100 - f.dischargeWh;
        expect(f.socEndWh).toBe(soc);
        expect(soc).toBeGreaterThanOrEqual(0);
        expect(soc).toBeLessThanOrEqual(SMALL.capacityWh);
        if (f.dischargeWh > 0) expect(soc).toBeGreaterThanOrEqual(input.reserveWh);
      });
    }
  });
});

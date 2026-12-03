import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ACTION_STEP_WH, BATTERY, SELL_PRICE } from '../src/domain/config';
import { costMilliYen, selfConsumptionAction } from '../src/domain/control';
import { forecastLoad, forecastPv, prices } from '../src/domain/forecast';
import { optimize, planSlots, totalCostMilliYen } from '../src/domain/optimizer';
import type { PlanInput } from '../src/domain/optimizer';
import type { Flow, Weather } from '../src/domain/types';
import { at, expectFlowConsistent, knownBug, makeFlow, SMALL_BATTERY, sum } from './helpers';

function input(partial: Partial<PlanInput> & Pick<PlanInput, 'loadWh'>): PlanInput {
  const slots = partial.loadWh.length;
  return {
    pvWh: Array<number>(slots).fill(0),
    prices: Array<number>(slots).fill(20),
    sellPrice: SELL_PRICE,
    initialSocWh: 0,
    reserveWh: 0,
    battery: BATTERY,
    ...partial,
  };
}

const actions = (plan: Flow[]) => plan.map((f) => [f.chargeWh, f.dischargeWh]);
const throughput = (plan: Flow[]) => sum(plan.map((f) => f.chargeWh + f.dischargeWh));

/** 計画が実行可能であること（残量の連鎖・上限・刻み・不足を超えない放電） */
function expectFeasible(plan: Flow[], given: PlanInput): void {
  expect(plan).toHaveLength(given.loadWh.length);
  let soc = given.initialSocWh;
  plan.forEach((flow, t) => {
    expect(flow.loadWh).toBe(at(given.loadWh, t));
    expect(flow.pvWh).toBe(at(given.pvWh, t));
    expect(flow.chargeWh % ACTION_STEP_WH).toBe(0);
    expect(flow.dischargeWh % ACTION_STEP_WH).toBe(0);
    // 蓄電池からは売電しない
    expect(flow.dischargeWh).toBeLessThanOrEqual(Math.max(0, flow.loadWh - flow.pvWh));
    expectFlowConsistent(flow, soc, given.battery);
    soc = flow.socEndWh;
  });
}

/**
 * 総当たりによる検算。コメント上の仕様どおり「買電は買電単価、売電は売電単価」で評価し、
 * （最小コスト, そのときの最小の充放電量合計）を返す。
 */
function bruteForce(given: PlanInput, respectReserve = false): { cost: number; throughput: number } {
  const { battery } = given;
  const gain = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100;
  const floorWh = respectReserve ? given.reserveWh : 0;
  const better = (a: { cost: number; throughput: number }, b: { cost: number; throughput: number }) =>
    a.cost < b.cost || (a.cost === b.cost && a.throughput < b.throughput) ? a : b;

  const search = (t: number, soc: number): { cost: number; throughput: number } => {
    if (t === given.loadWh.length) return { cost: 0, throughput: 0 };
    const load = at(given.loadWh, t);
    const pv = at(given.pvWh, t);
    const price = at(given.prices, t);
    const step = (charge: number, discharge: number, nextSoc: number) => {
      const net = load - pv + charge - discharge;
      const rest = search(t + 1, nextSoc);
      return {
        cost: costMilliYen(Math.max(0, net), Math.max(0, -net), price, given.sellPrice) + rest.cost,
        throughput: charge + discharge + rest.throughput,
      };
    };
    let best = step(0, 0, soc);
    for (let k = 1; k * ACTION_STEP_WH <= battery.maxChargeWh; k++) {
      if (soc + k * gain > battery.capacityWh) break;
      best = better(best, step(k * ACTION_STEP_WH, 0, soc + k * gain));
    }
    for (let k = 1; k * ACTION_STEP_WH <= battery.maxDischargeWh; k++) {
      const discharge = k * ACTION_STEP_WH;
      if (discharge > Math.max(0, load - pv) || soc - discharge < floorWh) break;
      best = better(best, step(0, discharge, soc - discharge));
    }
    return best;
  };
  return search(0, given.initialSocWh);
}

const wh10 = (max: number) => fc.integer({ min: 0, max: max / 10 }).map((n) => n * 10);

/** 小さな蓄電池での入力。withSurplus=false のときは発電が消費を超えない（売電が発生しない） */
function smallInputArb(withSurplus: boolean): fc.Arbitrary<PlanInput> {
  const slotArb = fc.record({ load: wh10(600), pv: wh10(800), price: fc.integer({ min: 10, max: 40 }) });
  return fc
    .record({
      slots: fc.array(slotArb, { minLength: 1, maxLength: 4 }),
      initialSocWh: wh10(SMALL_BATTERY.capacityWh),
    })
    .map(({ slots, initialSocWh }) => ({
      loadWh: slots.map((s) => s.load),
      pvWh: slots.map((s) => (withSurplus ? s.pv : Math.min(s.pv, s.load))),
      prices: slots.map((s) => s.price),
      sellPrice: SELL_PRICE,
      initialSocWh,
      reserveWh: 0,
      battery: SMALL_BATTERY,
    }));
}

describe('optimize: 個別の例', () => {
  it('コマがなければ空の計画', () => {
    expect(optimize(input({ loadWh: [] }))).toEqual([]);
  });

  it('蓄電池が空で単価が一定なら何もしない', () => {
    const plan = optimize(input({ loadWh: [500, 500, 500] }));
    expect(actions(plan)).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    expect(plan.map((f) => f.importWh)).toEqual([500, 500, 500]);
  });

  it('残量があれば放電して買電を減らす', () => {
    const plan = optimize(input({ loadWh: [500], initialSocWh: 1_000 }));
    expect(plan).toEqual([makeFlow({ loadWh: 500, dischargeWh: 500, socEndWh: 500 })]);
  });

  it('安いコマで充電し、高いコマで放電する', () => {
    // 1000Wh 充電（16 円）→ 900Wh 蓄電 → 900Wh 放電（32 円の買電を回避）
    const plan = optimize(input({ loadWh: [0, 900], prices: [16, 32] }));
    expect(plan).toEqual([
      makeFlow({ chargeWh: 1_000, importWh: 1_000, socEndWh: 900 }),
      makeFlow({ loadWh: 900, dischargeWh: 900, socEndWh: 0 }),
    ]);
    expect(totalCostMilliYen(plan, [16, 32], SELL_PRICE)).toBe(16_000);
  });

  it('充電ロスを考えると得にならない価格差では充電しない', () => {
    // 1000Wh × 30 円 = 30000 > 900Wh × 32 円 = 28800
    const plan = optimize(input({ loadWh: [0, 900], prices: [30, 32] }));
    expect(actions(plan)).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it('総コストが同じなら充放電量の合計が小さい計画を選ぶ', () => {
    // 1000Wh × 27 円 = 900Wh × 30 円 = 27000 で、充電してもしなくても同額
    const plan = optimize(input({ loadWh: [0, 900], prices: [27, 30] }));
    expect(throughput(plan)).toBe(0);
    expect(totalCostMilliYen(plan, [27, 30], SELL_PRICE)).toBe(27_000);
  });

  it('残量が限られるときは、単価の高いコマで放電する', () => {
    const plan = optimize(input({ loadWh: [500, 500], prices: [16, 32], initialSocWh: 500 }));
    expect(actions(plan)).toEqual([
      [0, 0],
      [0, 500],
    ]);
    const reversed = optimize(input({ loadWh: [500, 500], prices: [32, 16], initialSocWh: 500 }));
    expect(actions(reversed)).toEqual([
      [0, 500],
      [0, 0],
    ]);
  });

  it('放電は 100Wh 刻みで、不足分を超えない', () => {
    const plan = optimize(input({ loadWh: [250], initialSocWh: 1_000 }));
    expect(at(plan, 0).dischargeWh).toBe(200);
    expect(at(plan, 0).importWh).toBe(50);
    expect(at(plan, 0).exportWh).toBe(0);
  });

  it('不足が 1 刻みに満たなければ放電しない', () => {
    const plan = optimize(input({ loadWh: [90], initialSocWh: 1_000 }));
    expect(actions(plan)).toEqual([[0, 0]]);
  });

  it('発電で消費を賄えるコマでは放電しない', () => {
    const plan = optimize(input({ loadWh: [300], pvWh: [300], initialSocWh: 1_000 }));
    expect(actions(plan)).toEqual([[0, 0]]);
  });

  it('放電は 1 コマあたりの上限まで', () => {
    const plan = optimize(input({ loadWh: [2_000], initialSocWh: 5_000 }));
    expect(at(plan, 0).dischargeWh).toBe(BATTERY.maxDischargeWh);
    expect(at(plan, 0).importWh).toBe(500);
  });

  it('放電は残量まで', () => {
    const plan = optimize(input({ loadWh: [1_000], initialSocWh: 350 }));
    expect(at(plan, 0).dischargeWh).toBe(300);
    expect(at(plan, 0).socEndWh).toBe(50);
  });

  it('充電は 1 コマあたりの上限まで', () => {
    const plan = optimize(input({ loadWh: [0, 1_500, 1_500], prices: [1, 40, 40] }));
    expect(at(plan, 0).chargeWh).toBe(BATTERY.maxChargeWh);
    expect(at(plan, 0).socEndWh).toBe(1_350);
  });

  it('満充電を超える充電はしない', () => {
    const full = optimize(input({ loadWh: [0, 1_500], prices: [1, 40], initialSocWh: 10_000 }));
    expect(actions(full)).toEqual([
      [0, 0],
      [0, 1_500],
    ]);
    // 空きが 50Wh では 1 刻み（蓄電 90Wh）も入らない
    const nearlyFull = optimize(input({ loadWh: [0, 1_500], prices: [1, 40], initialSocWh: 9_950 }));
    expect(at(nearlyFull, 0).chargeWh).toBe(0);
    // 空きがちょうど 90Wh なら 1 刻みだけ入る（7 コマ × 1500Wh の放電先があり、充電した分を使い切れる）
    const loadWh = [0, 1_500, 1_500, 1_500, 1_500, 1_500, 1_500, 1_500];
    const peak = [1, 40, 40, 40, 40, 40, 40, 40];
    const room = optimize(input({ loadWh, prices: peak, initialSocWh: 9_910 }));
    expect(at(room, 0).chargeWh).toBe(100);
    expect(at(room, 0).socEndWh).toBe(10_000);
    // 空きが 80Wh では入らない
    const noRoom = optimize(input({ loadWh, prices: peak, initialSocWh: 9_920 }));
    expect(at(noRoom, 0).chargeWh).toBe(0);
  });

  it('計画の残量は初期残量から連続している', () => {
    const plan = optimize(input({ loadWh: [0, 900, 400], prices: [16, 32, 32], initialSocWh: 300 }));
    expectFeasible(plan, input({ loadWh: [0, 900, 400], prices: [16, 32, 32], initialSocWh: 300 }));
  });

  it('引数を書き換えない', () => {
    const given = input({ loadWh: [0, 900], pvWh: [0, 100], prices: [16, 32], initialSocWh: 500 });
    const copy = structuredClone(given);
    optimize(given);
    expect(given).toEqual(copy);
  });
});

describe('optimize: 性質', () => {
  it('売電が発生しない入力では、総当たりの最小コスト・最小充放電量と一致する', () => {
    fc.assert(
      fc.property(smallInputArb(false), (given) => {
        const plan = optimize(given);
        expectFeasible(plan, given);
        const best = bruteForce(given);
        expect(totalCostMilliYen(plan, given.prices, given.sellPrice)).toBe(best.cost);
        expect(throughput(plan)).toBe(best.throughput);
      }),
      { numRuns: 300 },
    );
  });

  it('余剰（売電）がある入力でも、計画は常に実行可能', () => {
    fc.assert(
      fc.property(smallInputArb(true), (given) => {
        expectFeasible(optimize(given), given);
      }),
      { numRuns: 300 },
    );
  });

  it('余剰がある入力でも、何もしない場合よりコストが高くならない', () => {
    fc.assert(
      fc.property(smallInputArb(true), (given) => {
        const plan = optimize(given);
        const idle = planSlots('STANDBY', given);
        expect(totalCostMilliYen(plan, given.prices, given.sellPrice)).toBeLessThanOrEqual(
          totalCostMilliYen(idle, given.prices, given.sellPrice),
        );
      }),
      { numRuns: 300 },
    );
  });

  it('実際の 1 日分（48 コマ・実機の蓄電池）でも実行可能で、何もしない場合より高くならない', () => {
    const weather = fc.constantFrom<Weather>('SUNNY', 'CLOUDY', 'RAINY');
    fc.assert(
      fc.property(
        weather,
        weather,
        fc.constantFrom('2026-06-01', '2026-06-06'),
        wh10(BATTERY.capacityWh),
        fc.integer({ min: 0, max: 47 }),
        (am, pm, date, initialSocWh, fromSlot) => {
          const given: PlanInput = {
            loadWh: forecastLoad(date).slice(fromSlot),
            pvWh: forecastPv({ am, pm }).slice(fromSlot),
            prices: prices().slice(fromSlot),
            sellPrice: SELL_PRICE,
            initialSocWh,
            reserveWh: 0,
            battery: BATTERY,
          };
          const plan = optimize(given);
          expectFeasible(plan, given);
          expect(totalCostMilliYen(plan, given.prices, SELL_PRICE)).toBeLessThanOrEqual(
            totalCostMilliYen(planSlots('STANDBY', given), given.prices, SELL_PRICE),
          );
        },
      ),
      { numRuns: 30 },
    );
  });
});

describe('optimize: 既知の不具合', () => {
  // 不具合: 内部のコスト計算（slotCost）が売電分にも買電単価を掛けており、sellPrice を使っていない。
  // 余剰を「買電単価で売れる」と見なすため、余剰を貯めて後で使う計画が選ばれにくくなる。
  knownBug('余剰の売電は売電単価で評価する（余剰を貯めて夜に使うほうが安い例）', () => {
    // 余剰 1000Wh を売ると 9 円、貯めれば後の 900Wh × 26 円 = 23.4 円の買電を避けられる
    const given = input({ loadWh: [0, 900], pvWh: [1_000, 0], prices: [32, 26] });
    const plan = optimize(given);
    expect(actions(plan)).toEqual([
      [1_000, 0],
      [0, 900],
    ]);
    expect(totalCostMilliYen(plan, given.prices, given.sellPrice)).toBe(0);
  });

  knownBug('余剰（売電）がある入力でも、総当たりの最小コストと一致する', () => {
    fc.assert(
      fc.property(smallInputArb(true), (given) => {
        const plan = optimize(given);
        expect(totalCostMilliYen(plan, given.prices, given.sellPrice)).toBe(bruteForce(given).cost);
      }),
      { numRuns: 300 },
    );
  });

  // 不具合: optimize は reserveWh を受け取るが使っておらず、残量 0 まで放電する計画を作る。
  // 実行時は clampPlannedAction が残量を守るため、計画と実績（および見込み電気代）が食い違う。
  knownBug('停電時用の残量を下回る放電は計画しない', () => {
    const given = input({ loadWh: [500, 500], prices: [32, 32], initialSocWh: 2_500, reserveWh: 2_000 });
    const plan = optimize(given);
    for (const flow of plan) expect(flow.socEndWh).toBeGreaterThanOrEqual(2_000);
    expect(sum(plan.map((f) => f.dischargeWh))).toBe(500);
  });

  knownBug('停電時用の残量がある入力でも、残量を守る総当たりの最小コストと一致する', () => {
    fc.assert(
      fc.property(smallInputArb(false), fc.integer({ min: 0, max: 5 }), (base, reserveSteps) => {
        const given = { ...base, reserveWh: reserveSteps * 100 };
        const plan = optimize(given);
        expect(totalCostMilliYen(plan, given.prices, given.sellPrice)).toBe(bruteForce(given, true).cost);
      }),
      { numRuns: 300 },
    );
  });
});

describe('planSlots', () => {
  const given = input({
    loadWh: [300, 200, 800, 500],
    pvWh: [0, 900, 100, 0],
    prices: [16, 26, 32, 32],
    initialSocWh: 2_300,
    reserveWh: 2_000,
  });

  it('OPTIMIZED は optimize の結果を返す', () => {
    expect(planSlots('OPTIMIZED', given)).toEqual(optimize(given));
  });

  it('STANDBY は全コマ待機で、残量が変わらない', () => {
    const plan = planSlots('STANDBY', given);
    expect(plan).toEqual([
      makeFlow({ loadWh: 300, importWh: 300, socEndWh: 2_300 }),
      makeFlow({ loadWh: 200, pvWh: 900, exportWh: 700, socEndWh: 2_300 }),
      makeFlow({ loadWh: 800, pvWh: 100, importWh: 700, socEndWh: 2_300 }),
      makeFlow({ loadWh: 500, importWh: 500, socEndWh: 2_300 }),
    ]);
  });

  it('SELF_CONSUMPTION は予測に自家消費ルールを順に適用する', () => {
    const plan = planSlots('SELF_CONSUMPTION', given);
    expect(plan).toEqual([
      // 不足 300 → 放電 300（残量 2300 → 2000 = 停電時用の残量）
      makeFlow({ loadWh: 300, dischargeWh: 300, socEndWh: 2_000 }),
      // 余剰 700 → 充電 700（蓄電 630）
      makeFlow({ loadWh: 200, pvWh: 900, chargeWh: 700, socEndWh: 2_630 }),
      // 不足 700 → 放電できるのは 630 まで
      makeFlow({ loadWh: 800, pvWh: 100, dischargeWh: 630, importWh: 70, socEndWh: 2_000 }),
      // 停電時用の残量しかないので放電しない
      makeFlow({ loadWh: 500, importWh: 500, socEndWh: 2_000 }),
    ]);
  });

  it('コマがなければ、どのモードでも空の計画', () => {
    for (const mode of ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'] as const) {
      expect(planSlots(mode, input({ loadWh: [] }))).toEqual([]);
    }
  });

  it('SELF_CONSUMPTION の各コマは、直前の残量に対する selfConsumptionAction と一致する', () => {
    fc.assert(
      fc.property(smallInputArb(true), fc.integer({ min: 0, max: 5 }), (base, reserveSteps) => {
        const scenario = { ...base, reserveWh: reserveSteps * 100 };
        const plan = planSlots('SELF_CONSUMPTION', scenario);
        let soc = scenario.initialSocWh;
        plan.forEach((flow, t) => {
          const action = selfConsumptionAction(at(scenario.loadWh, t), at(scenario.pvWh, t), soc, scenario.reserveWh, SMALL_BATTERY);
          expect({ chargeWh: flow.chargeWh, dischargeWh: flow.dischargeWh }).toEqual(action);
          expectFlowConsistent(flow, soc, SMALL_BATTERY);
          soc = flow.socEndWh;
        });
      }),
    );
  });
});

describe('totalCostMilliYen', () => {
  it('コマごとのコストの合計', () => {
    const flows = [makeFlow({ importWh: 1_000 }), makeFlow({ exportWh: 500 }), makeFlow({ importWh: 200 })];
    expect(totalCostMilliYen(flows, [16, 32, 26], 9)).toBe(16_000 - 4_500 + 5_200);
  });

  it('コマがなければ 0', () => {
    expect(totalCostMilliYen([], [], 9)).toBe(0);
  });
});

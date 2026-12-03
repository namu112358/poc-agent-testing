import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BATTERY } from '../src/domain/config';
import {
  chargeRoomWh,
  clampPlannedAction,
  computeFlow,
  costMilliYen,
  decideAction,
  selfConsumptionAction,
  storedWh,
} from '../src/domain/control';
import type { Mode } from '../src/domain/types';
import { expectFlowConsistent, knownBug, SMALL_BATTERY } from './helpers';

const RESERVE = 2_000;
const wh10 = (max: number) => fc.integer({ min: 0, max: max / 10 }).map((n) => n * 10);
const wh100 = (max: number) => fc.integer({ min: 0, max: max / 100 }).map((n) => n * 100);

describe('chargeRoomWh', () => {
  it.each([
    [10_000, 0],
    [9_950, 0], // 空き 50Wh では 1 刻み（蓄電 90Wh）も入らない
    [9_911, 0],
    [9_910, 100], // 空きがちょうど 90Wh
    [9_900, 100],
    [9_820, 200],
    [5_000, 5_500], // 5000 ÷ 90 = 55.5… → 55 刻み
    [0, 11_100],
  ])('残量 %d Wh のとき %d Wh まで充電できる', (soc, expected) => {
    expect(chargeRoomWh(soc, BATTERY)).toBe(expected);
  });

  it('残量が容量を超えていても負にならない', () => {
    expect(chargeRoomWh(10_500, BATTERY)).toBe(0);
  });

  it('充電効率に応じて変わる', () => {
    expect(chargeRoomWh(9_900, { ...BATTERY, chargeEfficiencyPercent: 100 })).toBe(100);
    expect(chargeRoomWh(9_901, { ...BATTERY, chargeEfficiencyPercent: 100 })).toBe(0);
    expect(chargeRoomWh(9_000, { ...BATTERY, chargeEfficiencyPercent: 50 })).toBe(2_000);
  });

  it('その量を充電しても満充電を超えず、もう 1 刻み足すと超える', () => {
    fc.assert(
      fc.property(wh10(BATTERY.capacityWh), (soc) => {
        const room = chargeRoomWh(soc, BATTERY);
        expect(room % 100).toBe(0);
        expect(soc + storedWh(room, BATTERY)).toBeLessThanOrEqual(BATTERY.capacityWh);
        expect(soc + storedWh(room + 100, BATTERY)).toBeGreaterThan(BATTERY.capacityWh);
      }),
    );
  });
});

describe('storedWh', () => {
  it('充電量に充電効率を掛けた量が蓄えられる', () => {
    expect(storedWh(1_000, BATTERY)).toBe(900);
    expect(storedWh(100, BATTERY)).toBe(90);
    expect(storedWh(0, BATTERY)).toBe(0);
    expect(storedWh(1_000, { ...BATTERY, chargeEfficiencyPercent: 100 })).toBe(1_000);
  });
});

describe('selfConsumptionAction', () => {
  it('余剰があれば、その分を充電する', () => {
    expect(selfConsumptionAction(200, 700, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 500, dischargeWh: 0 });
  });

  it('充電は 1 コマあたりの上限まで', () => {
    expect(selfConsumptionAction(0, 2_400, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 1_500, dischargeWh: 0 });
    expect(selfConsumptionAction(0, 1_500, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 1_500, dischargeWh: 0 });
  });

  it('充電は満充電までの空きまで', () => {
    expect(selfConsumptionAction(0, 1_000, 9_800, RESERVE, BATTERY)).toEqual({ chargeWh: 200, dischargeWh: 0 });
    expect(selfConsumptionAction(0, 1_000, 9_950, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 0 });
    expect(selfConsumptionAction(0, 1_000, 10_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 0 });
  });

  // 【要確認】余剰が 100Wh の倍数でない場合、充電量は切り上げられる。
  // 切り上げた分は買電で賄われる（例: 余剰 10Wh → 充電 100Wh、買電 90Wh）。現状の挙動を固定している。
  it('余剰が刻みの倍数でないとき、充電量は 100Wh 単位に切り上げる（現状の挙動）', () => {
    expect(selfConsumptionAction(190, 700, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 600, dischargeWh: 0 });
    expect(selfConsumptionAction(0, 10, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 100, dischargeWh: 0 });
  });

  it('過不足がなければ何もしない', () => {
    // 放電量は -0 で返る（JSON では 0 になる）ため、数値として 0 であることを確認する
    for (const action of [
      selfConsumptionAction(300, 300, 5_000, RESERVE, BATTERY),
      selfConsumptionAction(0, 0, 5_000, RESERVE, BATTERY),
    ]) {
      expect(action.chargeWh === 0).toBe(true);
      expect(action.dischargeWh === 0).toBe(true);
    }
  });

  it('不足があれば、その分を放電する（刻みに丸めない）', () => {
    expect(selfConsumptionAction(500, 200, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 300 });
    expect(selfConsumptionAction(370, 0, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 370 });
  });

  it('放電は 1 コマあたりの上限まで', () => {
    expect(selfConsumptionAction(2_000, 0, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 1_500 });
  });

  it('放電は停電時用の残量を残す', () => {
    expect(selfConsumptionAction(500, 0, 2_100, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 100 });
    expect(selfConsumptionAction(500, 0, 2_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 0 });
  });

  it('残量が停電時用の残量を下回っていても放電量は負にならない', () => {
    expect(selfConsumptionAction(500, 0, 1_500, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 0 });
  });

  it('停電時用の残量が 0 なら空になるまで放電できる', () => {
    expect(selfConsumptionAction(500, 0, 300, 0, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 300 });
  });

  it('制約を常に守る', () => {
    fc.assert(
      fc.property(wh10(3_000), wh10(2_500), wh10(10_000), wh100(5_000), (load, pv, soc, reserve) => {
        const action = selfConsumptionAction(load, pv, soc, reserve, BATTERY);
        expect(action.chargeWh).toBeGreaterThanOrEqual(0);
        expect(action.dischargeWh).toBeGreaterThanOrEqual(0);
        expect(Math.abs(action.chargeWh * action.dischargeWh)).toBe(0);
        expect(action.chargeWh).toBeLessThanOrEqual(BATTERY.maxChargeWh);
        expect(action.dischargeWh).toBeLessThanOrEqual(BATTERY.maxDischargeWh);
        expect(soc + storedWh(action.chargeWh, BATTERY)).toBeLessThanOrEqual(BATTERY.capacityWh);
        if (pv <= load) expect(action.chargeWh).toBe(0);
        if (pv >= load) expect(Math.abs(action.dischargeWh)).toBe(0);
        // 放電は不足分まで（蓄電池から売電しない）、かつ停電時用の残量を割らない
        expect(action.dischargeWh).toBeLessThanOrEqual(Math.max(0, load - pv));
        if (action.dischargeWh > 0) expect(soc - action.dischargeWh).toBeGreaterThanOrEqual(reserve);
      }),
    );
  });
});

describe('clampPlannedAction', () => {
  const idle = { chargeWh: 0, dischargeWh: 0 };

  it('計画が待機なら待機', () => {
    expect(clampPlannedAction(idle, 500, 0, 5_000, RESERVE, BATTERY)).toEqual(idle);
    expect(clampPlannedAction(idle, 0, 2_000, 5_000, RESERVE, BATTERY)).toEqual(idle);
  });

  it('不足が計画以上なら計画どおり放電する', () => {
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 800, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 500,
    });
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 500, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 500,
    });
  });

  it('実際の消費が計画より少なければ、放電を消費分に抑える（発電なし）', () => {
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 300, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 300,
    });
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 0, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  // 不具合と考えられる挙動: 放電の上限が `Math.max(deficit, loadWh)`（＝常に loadWh）になっており、
  // 発電で賄えている分まで放電して、その分が売電（9 円/kWh）に回る。
  // 最適化（optimize）は放電を不足分までに制限しているので、実行時だけ食い違っている。
  knownBug('発電がある場合、放電は不足分（消費 − 発電）までに抑える', () => {
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 500, 300, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 200,
    });
  });

  knownBug('発電が消費を上回っている場合、計画が放電でも放電しない', () => {
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 500, 800, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  it('放電は停電時用の残量を残す', () => {
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 800, 0, 2_200, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 200,
    });
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 800, 0, 2_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
    expect(clampPlannedAction({ chargeWh: 0, dischargeWh: 500 }, 800, 0, 1_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  it('充電は計画どおり行う（実際の消費・発電によらない）', () => {
    expect(clampPlannedAction({ chargeWh: 1_000, dischargeWh: 0 }, 500, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 1_000,
      dischargeWh: 0,
    });
    expect(clampPlannedAction({ chargeWh: 1_000, dischargeWh: 0 }, 0, 2_000, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 1_000,
      dischargeWh: 0,
    });
  });

  it('充電は満充電までの空きまで', () => {
    expect(clampPlannedAction({ chargeWh: 1_000, dischargeWh: 0 }, 0, 0, 9_500, RESERVE, BATTERY)).toEqual({
      chargeWh: 500,
      dischargeWh: 0,
    });
    expect(clampPlannedAction({ chargeWh: 1_000, dischargeWh: 0 }, 0, 0, 10_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  it('計画を超える充放電はせず、残量の制約を守る', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          wh100(1_500).map((chargeWh) => ({ chargeWh, dischargeWh: 0 })),
          wh100(1_500).map((dischargeWh) => ({ chargeWh: 0, dischargeWh })),
        ),
        wh10(3_000),
        wh10(2_500),
        wh10(10_000),
        wh100(5_000),
        (planned, load, pv, soc, reserve) => {
          const action = clampPlannedAction(planned, load, pv, soc, reserve, BATTERY);
          expect(action.chargeWh).toBeGreaterThanOrEqual(0);
          expect(action.dischargeWh).toBeGreaterThanOrEqual(0);
          expect(action.chargeWh).toBeLessThanOrEqual(planned.chargeWh);
          expect(action.dischargeWh).toBeLessThanOrEqual(planned.dischargeWh);
          expect(action.dischargeWh).toBeLessThanOrEqual(load);
          expect(soc + storedWh(action.chargeWh, BATTERY)).toBeLessThanOrEqual(BATTERY.capacityWh);
          if (action.dischargeWh > 0) expect(soc - action.dischargeWh).toBeGreaterThanOrEqual(reserve);
        },
      ),
    );
  });
});

describe('decideAction', () => {
  const planned = { chargeWh: 0, dischargeWh: 400 };

  it('STANDBY は計画や過不足によらず何もしない', () => {
    expect(decideAction('STANDBY', planned, 800, 0, 5_000, RESERVE, BATTERY)).toEqual({ chargeWh: 0, dischargeWh: 0 });
    expect(decideAction('STANDBY', { chargeWh: 1_000, dischargeWh: 0 }, 0, 2_000, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 0,
    });
  });

  it('SELF_CONSUMPTION は計画を無視して自家消費ルールに従う', () => {
    expect(decideAction('SELF_CONSUMPTION', planned, 800, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 800,
    });
    expect(decideAction('SELF_CONSUMPTION', planned, 0, 700, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 700,
      dischargeWh: 0,
    });
  });

  it('OPTIMIZED は計画に従う', () => {
    expect(decideAction('OPTIMIZED', planned, 800, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 0,
      dischargeWh: 400,
    });
    expect(decideAction('OPTIMIZED', { chargeWh: 1_000, dischargeWh: 0 }, 800, 0, 5_000, RESERVE, BATTERY)).toEqual({
      chargeWh: 1_000,
      dischargeWh: 0,
    });
  });

  it('各モードは対応するルールと同じ結果を返す', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Mode>('OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'),
        wh100(1_500),
        fc.boolean(),
        wh10(3_000),
        wh10(2_500),
        wh10(10_000),
        (mode, amount, charging, load, pv, soc) => {
          const plan = charging ? { chargeWh: amount, dischargeWh: 0 } : { chargeWh: 0, dischargeWh: amount };
          const expected =
            mode === 'STANDBY'
              ? { chargeWh: 0, dischargeWh: 0 }
              : mode === 'SELF_CONSUMPTION'
                ? selfConsumptionAction(load, pv, soc, RESERVE, BATTERY)
                : clampPlannedAction(plan, load, pv, soc, RESERVE, BATTERY);
          expect(decideAction(mode, plan, load, pv, soc, RESERVE, BATTERY)).toEqual(expected);
        },
      ),
    );
  });
});

describe('computeFlow', () => {
  it('何もしないとき、不足は買電になる', () => {
    expect(computeFlow(500, 200, { chargeWh: 0, dischargeWh: 0 }, 5_000, BATTERY)).toEqual({
      loadWh: 500,
      pvWh: 200,
      chargeWh: 0,
      dischargeWh: 0,
      importWh: 300,
      exportWh: 0,
      socEndWh: 5_000,
    });
  });

  it('何もしないとき、余剰は売電になる', () => {
    const flow = computeFlow(200, 1_000, { chargeWh: 0, dischargeWh: 0 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(0);
    expect(flow.exportWh).toBe(800);
    expect(flow.socEndWh).toBe(5_000);
  });

  it('過不足がなければ買電も売電も 0', () => {
    const flow = computeFlow(300, 300, { chargeWh: 0, dischargeWh: 0 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(0);
    expect(flow.exportWh).toBe(0);
  });

  it('充電分は買電が増え、残量は充電効率を掛けた分だけ増える', () => {
    const flow = computeFlow(500, 0, { chargeWh: 1_000, dischargeWh: 0 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(1_500);
    expect(flow.exportWh).toBe(0);
    expect(flow.chargeWh).toBe(1_000);
    expect(flow.socEndWh).toBe(5_900);
  });

  it('余剰からの充電は売電が減る', () => {
    const flow = computeFlow(200, 1_000, { chargeWh: 500, dischargeWh: 0 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(0);
    expect(flow.exportWh).toBe(300);
    expect(flow.socEndWh).toBe(5_450);
  });

  it('放電分は買電が減り、残量は放電量だけ減る（放電にロスはない）', () => {
    const flow = computeFlow(800, 100, { chargeWh: 0, dischargeWh: 500 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(200);
    expect(flow.exportWh).toBe(0);
    expect(flow.dischargeWh).toBe(500);
    expect(flow.socEndWh).toBe(4_500);
  });

  it('不足を超える放電は売電になる', () => {
    const flow = computeFlow(300, 0, { chargeWh: 0, dischargeWh: 500 }, 5_000, BATTERY);
    expect(flow.importWh).toBe(0);
    expect(flow.exportWh).toBe(200);
  });

  it('蓄電池の充電効率を使う', () => {
    const flow = computeFlow(0, 0, { chargeWh: 200, dischargeWh: 0 }, 100, { ...SMALL_BATTERY, chargeEfficiencyPercent: 50 });
    expect(flow.socEndWh).toBe(200);
  });

  it('需給は常に一致し、買電と売電は同時に起きない', () => {
    fc.assert(
      fc.property(
        wh10(3_000),
        wh10(2_500),
        wh100(1_500),
        fc.boolean(),
        wh10(8_000).map((n) => n + 1_500),
        (load, pv, amount, charging, soc) => {
          // 残量の範囲に収まる指示だけを与える
          const action = charging
            ? { chargeWh: Math.min(amount, chargeRoomWh(soc, BATTERY)), dischargeWh: 0 }
            : { chargeWh: 0, dischargeWh: amount };
          const flow = computeFlow(load, pv, action, soc, BATTERY);
          expectFlowConsistent(flow, soc);
          expect(flow.loadWh).toBe(load);
          expect(flow.pvWh).toBe(pv);
        },
      ),
    );
  });
});

describe('costMilliYen', () => {
  it('買電量 × 買電単価 − 売電量 × 売電単価', () => {
    expect(costMilliYen(1_000, 0, 32, 9)).toBe(32_000);
    expect(costMilliYen(0, 1_000, 32, 9)).toBe(-9_000);
    expect(costMilliYen(500, 200, 26, 9)).toBe(11_200);
    expect(costMilliYen(0, 0, 16, 9)).toBe(0);
  });

  it('売電には買電単価ではなく売電単価を使う', () => {
    expect(costMilliYen(0, 100, 16, 9)).toBe(costMilliYen(0, 100, 32, 9));
  });
});

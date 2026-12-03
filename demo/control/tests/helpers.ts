import fc from 'fast-check';
import { expect, it } from 'vitest';
import { BATTERY, SLOTS_PER_DAY } from '../src/domain/config';
import { forecastLoad, forecastPv } from '../src/domain/forecast';
import type { BatterySpec, Flow, Scenario, Weather } from '../src/domain/types';

// プロパティベーステストの乱数シードを固定し、実行のたびに結果が変わらないようにする
// （全テストファイルがこのファイルを import する）。FC_SEED=<整数> で別のシードを試せる。
fc.configureGlobal({ seed: Number(process.env.FC_SEED ?? 20260601) });

/**
 * 既知の不具合（と考えられる挙動）を「あるべき姿」で記述したテスト用。
 * 通常は it.fails として実行される（＝現状は失敗することを確認する。修正されるとこのテストが
 * 赤くなるので、そのとき knownBug を it に置き換える）。
 * SHOW_KNOWN_BUGS=1 npx vitest run とすると通常の it として実行され、失敗内容を確認できる。
 */
export const knownBug = process.env.SHOW_KNOWN_BUGS ? it : it.fails;

/** 総当たりで検算できる小さな蓄電池 */
export const SMALL_BATTERY: BatterySpec = {
  capacityWh: 1_000,
  maxChargeWh: 300,
  maxDischargeWh: 300,
  chargeEfficiencyPercent: 90,
};

export function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`index ${index} is out of range`);
  return item;
}

export function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function makeFlow(partial: Partial<Flow> = {}): Flow {
  return { loadWh: 0, pvWh: 0, chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 0, ...partial };
}

/** 1 コマの電力の流れが物理的に整合していることを確認する */
export function expectFlowConsistent(flow: Flow, socStartWh: number, battery: BatterySpec = BATTERY): void {
  for (const value of [flow.loadWh, flow.pvWh, flow.chargeWh, flow.dischargeWh, flow.importWh, flow.exportWh]) {
    expect(value).toBeGreaterThanOrEqual(0);
  }
  // 需給の一致: 消費 + 充電 + 売電 = 発電 + 放電 + 買電
  expect(flow.loadWh + flow.chargeWh + flow.exportWh).toBe(flow.pvWh + flow.dischargeWh + flow.importWh);
  // 買電と売電、充電と放電は同時に起きない
  // （放電量が -0 になる場合があるため、絶対値で比較する）
  expect(Math.abs(flow.importWh * flow.exportWh)).toBe(0);
  expect(Math.abs(flow.chargeWh * flow.dischargeWh)).toBe(0);
  expect(flow.chargeWh).toBeLessThanOrEqual(battery.maxChargeWh);
  expect(flow.dischargeWh).toBeLessThanOrEqual(battery.maxDischargeWh);
  expect(flow.socEndWh).toBe(socStartWh + (flow.chargeWh * battery.chargeEfficiencyPercent) / 100 - flow.dischargeWh);
  expect(flow.socEndWh).toBeGreaterThanOrEqual(0);
  expect(flow.socEndWh).toBeLessThanOrEqual(battery.capacityWh);
}

export interface DaySpec {
  date: string;
  forecast?: { am: Weather; pm: Weather };
  /** 省略時は予測どおり */
  actualLoadWh?: number[];
  /** 省略時は予測どおり */
  actualPvWh?: number[];
}

const SUNNY = { am: 'SUNNY', pm: 'SUNNY' } as const;

/** 実績が（指定しない限り）予測と完全に一致するシナリオ */
export function makeScenario(days: DaySpec[], initialSocWh = 5_000): Scenario {
  return {
    initialSocWh,
    days: days.map((d) => {
      const forecastWeather = d.forecast ?? { ...SUNNY };
      const actualLoadWh = d.actualLoadWh ?? forecastLoad(d.date);
      const actualPvWh = d.actualPvWh ?? forecastPv(forecastWeather);
      expect(actualLoadWh).toHaveLength(SLOTS_PER_DAY);
      expect(actualPvWh).toHaveLength(SLOTS_PER_DAY);
      return { date: d.date, forecastWeather, actualLoadWh, actualPvWh };
    }),
  };
}

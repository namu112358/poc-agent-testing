// 仕様書（docs/spec.md）の表と式を、実装とは独立に書き写したもの。
// テストの期待値はここから求め、src/ の関数は使わない。
import type { Weather } from '../../src/domain/types';

export const CAPACITY_WH = 10_000;
export const MAX_CHARGE_WH = 1_500;
export const MAX_DISCHARGE_WH = 1_500;
export const SELL = 9;

/** 配列の要素を取り出す。範囲外ならテストの誤りとして例外にする */
export function at<T>(items: readonly T[], index: number): T {
  const value = items[index];
  if (value === undefined) throw new Error(`index ${index} is out of range (length ${items.length})`);
  return value;
}

export function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/** FCT-03 の表: 晴天係数（%）。コマ 10〜23、午後は逆順 */
const CLEAR_AM = [3, 10, 17, 23, 29, 35, 40, 45, 49, 53, 55, 58, 59, 60];
export const CLEAR_PERCENT: number[] = [
  ...Array<number>(10).fill(0),
  ...CLEAR_AM,
  ...[...CLEAR_AM].reverse(),
  ...Array<number>(10).fill(0),
];

/** FCT-02 */
export const WEATHER_PCT: Record<Weather, number> = { SUNNY: 100, CLOUDY: 45, RAINY: 15 };

/** FCT-03: 2,500 × 晴天係数 × 天気係数 ÷ 10,000 を 10 Wh 単位に切り捨て（整数のまま計算する） */
export function specPv(am: Weather, pm: Weather): number[] {
  return CLEAR_PERCENT.map((clear, slot) => {
    const weather = slot < 24 ? am : pm;
    return Math.floor((2500 * clear * WEATHER_PCT[weather]) / 100_000) * 10;
  });
}

/** FCT-04: 2,500 × 晴天係数 ÷ 100 を 10 Wh 単位に切り捨て */
export function specClearSky(slot: number): number {
  return Math.floor((2500 * at(CLEAR_PERCENT, slot)) / 1000) * 10;
}

/** FCT-05: 標準負荷パターン */
export function specLoad(holiday: boolean): number[] {
  const bands: [number, number][] = holiday
    ? [[14, 150], [18, 400], [34, 450], [38, 550], [44, 700], [48, 350]]
    : [[12, 150], [16, 400], [34, 200], [38, 500], [44, 700], [48, 350]];
  return Array.from({ length: 48 }, (_, slot) => {
    const band = bands.find(([to]) => slot < to);
    if (!band) throw new Error('unreachable');
    return band[1];
  });
}

/** TRF-01 */
export function specPrice(slot: number): number {
  if (slot <= 13) return 16;
  if (slot <= 19) return 32;
  if (slot <= 33) return 26;
  if (slot <= 45) return 32;
  return 16;
}

export const SPEC_PRICES: number[] = Array.from({ length: 48 }, (_, slot) => specPrice(slot));

/** 仕様書 13 章のデモ用データ（日付・曜日・天気予報） */
export const SPEC_DAYS: { date: string; holiday: boolean; am: Weather; pm: Weather }[] = [
  { date: '2026-06-01', holiday: false, am: 'SUNNY', pm: 'SUNNY' },
  { date: '2026-06-02', holiday: false, am: 'SUNNY', pm: 'CLOUDY' },
  { date: '2026-06-03', holiday: false, am: 'SUNNY', pm: 'SUNNY' },
  { date: '2026-06-04', holiday: false, am: 'CLOUDY', pm: 'RAINY' },
  { date: '2026-06-05', holiday: false, am: 'RAINY', pm: 'CLOUDY' },
  { date: '2026-06-06', holiday: true, am: 'SUNNY', pm: 'SUNNY' },
  { date: '2026-06-07', holiday: true, am: 'CLOUDY', pm: 'SUNNY' },
];

/** FLW-01: 差引から買電量・売電量を求める */
export function specGrid(loadWh: number, pvWh: number, chargeWh: number, dischargeWh: number) {
  const net = loadWh - pvWh + chargeWh - dischargeWh;
  return { importWh: Math.max(net, 0), exportWh: Math.max(-net, 0) };
}

/** TRF-03 */
export function specCost(importWh: number, exportWh: number, price: number): number {
  return importWh * price - exportWh * SELL;
}

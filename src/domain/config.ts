import type { BatterySpec, Settings, Weather } from './types';

export const SLOTS_PER_DAY = 48;

export const BATTERY: BatterySpec = {
  capacityWh: 10_000,
  maxChargeWh: 1_500,
  maxDischargeWh: 1_500,
  chargeEfficiencyPercent: 90,
};

/** 計画上の充放電量の刻み */
export const ACTION_STEP_WH = 100;

export const PV_CAPACITY_W = 5_000;
/** 定格で 30 分発電した場合の電力量 */
export const PV_SLOT_RATED_WH = PV_CAPACITY_W / 2;

/** 売電単価（円/kWh） */
export const SELL_PRICE = 9;

export const DEFAULT_SETTINGS: Settings = { mode: 'OPTIMIZED', reservePercent: 20 };
export const MAX_RESERVE_PERCENT = 50;

/** 再計画（ずれ検知）の条件 */
export const DEVIATION_MIN_FORECAST_WH = 1_000;
export const DEVIATION_THRESHOLD_PERCENT = 30;

/** 晴天時の出力係数（定格に対する %）。コマ 0 = 0:00〜0:30 */
export const CLEAR_SKY_PERCENT: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 10, 17, 23, 29, 35, 40, 45, 49, 53, 55, 58, 59, 60,
  60, 59, 58, 55, 53, 49, 45, 40, 35, 29, 23, 17, 10, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

export const WEATHER_PERCENT: Record<Weather, number> = { SUNNY: 100, CLOUDY: 45, RAINY: 15 };

/** 買電単価（円/kWh）の時間帯。from 以上 to 未満のコマに適用 */
export const TARIFF: readonly { from: number; to: number; price: number }[] = [
  { from: 0, to: 14, price: 16 },
  { from: 14, to: 20, price: 32 },
  { from: 20, to: 34, price: 26 },
  { from: 34, to: 46, price: 32 },
  { from: 46, to: 48, price: 16 },
];

/** 標準負荷パターン（Wh/コマ）。from 以上 to 未満のコマに適用 */
export const LOAD_PATTERN: Record<'weekday' | 'holiday', readonly { from: number; to: number; wh: number }[]> = {
  weekday: [
    { from: 0, to: 12, wh: 150 },
    { from: 12, to: 16, wh: 400 },
    { from: 16, to: 34, wh: 200 },
    { from: 34, to: 38, wh: 500 },
    { from: 38, to: 44, wh: 700 },
    { from: 44, to: 48, wh: 350 },
  ],
  holiday: [
    { from: 0, to: 14, wh: 150 },
    { from: 14, to: 18, wh: 400 },
    { from: 18, to: 34, wh: 450 },
    { from: 34, to: 38, wh: 550 },
    { from: 38, to: 44, wh: 700 },
    { from: 44, to: 48, wh: 350 },
  ],
};

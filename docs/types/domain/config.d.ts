import type { BatterySpec, Settings, Weather } from './types';
export declare const SLOTS_PER_DAY = 48;
export declare const BATTERY: BatterySpec;
/** 計画上の充放電量の刻み */
export declare const ACTION_STEP_WH = 100;
export declare const PV_CAPACITY_W = 5000;
/** 定格で 30 分発電した場合の電力量 */
export declare const PV_SLOT_RATED_WH: number;
/** 売電単価（円/kWh） */
export declare const SELL_PRICE = 9;
export declare const DEFAULT_SETTINGS: Settings;
export declare const MAX_RESERVE_PERCENT = 50;
/** 再計画（ずれ検知）の条件 */
export declare const DEVIATION_MIN_FORECAST_WH = 1000;
export declare const DEVIATION_THRESHOLD_PERCENT = 30;
/** 晴天時の出力係数（定格に対する %）。コマ 0 = 0:00〜0:30 */
export declare const CLEAR_SKY_PERCENT: readonly number[];
export declare const WEATHER_PERCENT: Record<Weather, number>;
/** 買電単価（円/kWh）の時間帯。from 以上 to 未満のコマに適用 */
export declare const TARIFF: readonly {
    from: number;
    to: number;
    price: number;
}[];
/** 標準負荷パターン（Wh/コマ）。from 以上 to 未満のコマに適用 */
export declare const LOAD_PATTERN: Record<'weekday' | 'holiday', readonly {
    from: number;
    to: number;
    wh: number;
}[]>;

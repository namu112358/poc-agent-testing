import type { Weather } from './types';
export declare function floor10(value: number): number;
export declare function slotTime(slot: number): string;
export declare function isValidDate(date: string): boolean;
export declare function weekdayOf(date: string): string;
/** 土曜・日曜を休日とする */
export declare function isHoliday(date: string): boolean;
export declare function priceAt(slot: number): number;
export declare function prices(): number[];
/** 晴天時（天気係数 100%）の発電量 */
export declare function clearSkyWh(slot: number): number;
/** 天気予報に基づく 1 日分の発電量予測。午前はコマ 0〜23、午後はコマ 24〜47 */
export declare function forecastPv(weather: {
    am: Weather;
    pm: Weather;
}): number[];
/** 標準負荷パターンに基づく 1 日分の消費量予測 */
export declare function forecastLoad(date: string): number[];
/**
 * ずれ検知後の予測補正。対象コマ以降の当初予測に「累積実績 ÷ 累積予測」を掛け、
 * 晴天時の発電量を上限とする。
 */
export declare function correctPvForecast(original: number[], fromSlot: number, cumulativeActualWh: number, cumulativeForecastWh: number): number[];

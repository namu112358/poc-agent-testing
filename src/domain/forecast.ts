import { CLEAR_SKY_PERCENT, LOAD_PATTERN, PV_SLOT_RATED_WH, SLOTS_PER_DAY, TARIFF, WEATHER_PERCENT } from './config';
import type { Weather } from './types';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function floor10(value: number): number {
  return Math.floor(value / 10) * 10;
}

export function slotTime(slot: number): string {
  const hour = String(Math.floor(slot / 2)).padStart(2, '0');
  return `${hour}:${slot % 2 === 0 ? '00' : '30'}`;
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] as string;
}

/** 土曜・日曜を休日とする */
export function isHoliday(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

export function priceAt(slot: number): number {
  return (TARIFF.find((band) => slot >= band.from && slot < band.to) as { price: number }).price;
}

export function prices(): number[] {
  return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => priceAt(slot));
}

/** 晴天時（天気係数 100%）の発電量 */
export function clearSkyWh(slot: number): number {
  return floor10((PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number)) / 100);
}

/** 天気予報に基づく 1 日分の発電量予測。午前はコマ 0〜23、午後はコマ 24〜47 */
export function forecastPv(weather: { am: Weather; pm: Weather }): number[] {
  return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {
    const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];
    return floor10((PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number) * factor) / 10_000);
  });
}

/** 標準負荷パターンに基づく 1 日分の消費量予測 */
export function forecastLoad(date: string): number[] {
  const pattern = LOAD_PATTERN[isHoliday(date) ? 'holiday' : 'weekday'];
  return Array.from(
    { length: SLOTS_PER_DAY },
    (_, slot) => (pattern.find((band) => slot >= band.from && slot < band.to) as { wh: number }).wh,
  );
}

/**
 * ずれ検知後の予測補正。対象コマ以降の当初予測に「累積実績 ÷ 累積予測」を掛け、
 * 晴天時の発電量を上限とする。
 */
export function correctPvForecast(
  original: number[],
  fromSlot: number,
  cumulativeActualWh: number,
  cumulativeForecastWh: number,
): number[] {
  return original.map((wh, slot) =>
    slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),
  );
}

import { CLEAR_SKY_PERCENT, PV_SLOT_RATED_WH, SLOTS_PER_DAY, WEATHER_PERCENT } from './config';
import { floor10, forecastLoad } from './forecast';
import type { Scenario, Weather } from './types';

type Halves = { am: Weather; pm: Weather };

/** デモ用の 1 週間。予報が外れる日（6/3、6/5）を含む */
const WEEK: { date: string; forecast: Halves; actual: Halves }[] = [
  { date: '2026-06-01', forecast: { am: 'SUNNY', pm: 'SUNNY' }, actual: { am: 'SUNNY', pm: 'SUNNY' } },
  { date: '2026-06-02', forecast: { am: 'SUNNY', pm: 'CLOUDY' }, actual: { am: 'SUNNY', pm: 'CLOUDY' } },
  { date: '2026-06-03', forecast: { am: 'SUNNY', pm: 'SUNNY' }, actual: { am: 'CLOUDY', pm: 'CLOUDY' } },
  { date: '2026-06-04', forecast: { am: 'CLOUDY', pm: 'RAINY' }, actual: { am: 'CLOUDY', pm: 'RAINY' } },
  { date: '2026-06-05', forecast: { am: 'RAINY', pm: 'CLOUDY' }, actual: { am: 'SUNNY', pm: 'SUNNY' } },
  { date: '2026-06-06', forecast: { am: 'SUNNY', pm: 'SUNNY' }, actual: { am: 'SUNNY', pm: 'SUNNY' } },
  { date: '2026-06-07', forecast: { am: 'CLOUDY', pm: 'SUNNY' }, actual: { am: 'CLOUDY', pm: 'SUNNY' } },
];

/** 再現可能な擬似乱数（mulberry32） */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * デモ用の実績データを生成する（シミュレータ）。
 * 実績は予測の式に実際の天気とコマごとのゆらぎを掛けたもので、毎回同じ値になる。
 */
export function defaultScenario(): Scenario {
  const next = random(20260601);
  return {
    initialSocWh: 5_000,
    days: WEEK.map(({ date, forecast, actual }) => {
      const pattern = forecastLoad(date);
      return {
        date,
        forecastWeather: forecast,
        actualLoadWh: pattern.map((wh) => floor10(wh * (0.8 + 0.5 * next()))),
        actualPvWh: Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {
          const weather = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? actual.am : actual.pm];
          const base = (PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number) * weather) / 10_000;
          return Math.min(PV_SLOT_RATED_WH, floor10(base * (0.9 + 0.2 * next())));
        }),
      };
    }),
  };
}

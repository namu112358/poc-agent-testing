// 実績データ（Scenario）を自作する補助関数。
import { BATTERY } from '../../src/domain/config';
import { HomeEnergySystem } from '../../src/domain/home';
import type { DayView, Flow, Scenario, ScenarioDay, SlotView } from '../../src/domain/types';
import { at, SPEC_DAYS, specLoad, specPv } from './spec';

export const D1 = '2026-06-01';
export const D2 = '2026-06-02';
export const D3 = '2026-06-03';
export const D4 = '2026-06-04';

type Override = { pv?: Record<number, number> | number[]; load?: Record<number, number> | number[] };

function apply(base: number[], override: Record<number, number> | number[] | undefined): number[] {
  if (!override) return base;
  if (Array.isArray(override)) return [...override];
  const result = [...base];
  for (const [slot, value] of Object.entries(override)) result[Number(slot)] = value;
  return result;
}

/**
 * 「実績=予測」のデータを先頭から days 日分つくる。
 * overrides で、日（0 始まり）ごとに特定コマの実績を差し替えられる。
 */
export function makeScenario(days: number, overrides: Record<number, Override> = {}): Scenario {
  const result: ScenarioDay[] = SPEC_DAYS.slice(0, days).map((day, index) => ({
    date: day.date,
    forecastWeather: { am: day.am, pm: day.pm },
    actualLoadWh: apply(specLoad(day.holiday), overrides[index]?.load),
    actualPvWh: apply(specPv(day.am, day.pm), overrides[index]?.pv),
  }));
  return { initialSocWh: 5000, days: result };
}

export function makeHome(days: number, overrides: Record<number, Override> = {}): HomeEnergySystem {
  return new HomeEnergySystem(makeScenario(days, overrides));
}

/** 下振れ実績（TC-PLN-016）: コマ 0〜13 は当初予測どおり、コマ 14 は 710、コマ 15 は 0 */
export const UNDER: Record<number, number> = { 14: 710, 15: 0 };

/** 予報が 1 種類だけの 1 日のデータ（ずれ検知のしきい値の確認用） */
export function singleDayHome(weather: 'SUNNY' | 'CLOUDY' | 'RAINY', pv: Record<number, number>): HomeEnergySystem {
  return new HomeEnergySystem({
    initialSocWh: 5000,
    days: [
      {
        date: D1,
        forecastWeather: { am: weather, pm: weather },
        actualLoadWh: specLoad(false),
        actualPvWh: apply(specPv(weather, weather), pv),
      },
    ],
  });
}

export function slotOf(day: DayView, slot: number): SlotView {
  return at(day.slots, slot);
}

export function actualOf(day: DayView, slot: number): Flow {
  const flow = slotOf(day, slot).actual;
  if (!flow) throw new Error(`コマ ${slot} に実績がありません`);
  return flow;
}

export function planOf(day: DayView, slot: number): Flow {
  const flow = slotOf(day, slot).plan;
  if (!flow) throw new Error(`コマ ${slot} に計画がありません`);
  return flow;
}

/** 更新履歴を（開始コマ, 理由）の組にする。時刻の意味は質問票 Q5 のため比べない */
export function replansOf(day: DayView): [number, string][] {
  return day.replans.map((r) => [r.slot, r.reason]);
}

export { BATTERY };

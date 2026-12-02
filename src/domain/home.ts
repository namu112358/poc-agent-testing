import {
  BATTERY,
  DEFAULT_SETTINGS,
  DEVIATION_MIN_FORECAST_WH,
  DEVIATION_THRESHOLD_PERCENT,
  MAX_RESERVE_PERCENT,
  PV_CAPACITY_W,
  SELL_PRICE,
  SLOTS_PER_DAY,
} from './config';
import { computeFlow, decideAction } from './control';
import { EnergyError } from './errors';
import { correctPvForecast, forecastLoad, forecastPv, isHoliday, isValidDate, prices, slotTime, weekdayOf } from './forecast';
import { planSlots } from './optimizer';
import { defaultScenario } from './scenario';
import { summarize } from './summary';
import type {
  DayInfo,
  DayState,
  DayView,
  Flow,
  Mode,
  ReplanEvent,
  ReplanReason,
  Scenario,
  ScenarioDay,
  Settings,
  Status,
} from './types';

const MODES: readonly Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];

interface DayRecord {
  source: ScenarioDay;
  loadForecast: number[];
  pvOriginal: number[];
  pvForecast: number[];
  plan: (Flow | null)[];
  actual: (Flow | null)[];
  replans: ReplanEvent[];
  deviationReplanned: boolean;
}

export class HomeEnergySystem {
  private readonly prices = prices();
  private days: DayRecord[] = [];
  /** 次に実行するコマの通し番号（先頭日のコマ 0 が 0） */
  private cursor = 0;
  private socWh = 0;
  private settings: Settings = { ...DEFAULT_SETTINGS };

  constructor(private readonly scenario: Scenario = defaultScenario()) {
    this.reset();
  }

  /** 初期状態に戻す。advanceSlots を指定すると、その数だけコマを進めた状態にする */
  reset(advanceSlots = 0): void {
    this.days = this.scenario.days.map((source) => {
      const pvOriginal = forecastPv(source.forecastWeather);
      return {
        source,
        loadForecast: forecastLoad(source.date),
        pvOriginal,
        pvForecast: [...pvOriginal],
        plan: Array<Flow | null>(SLOTS_PER_DAY).fill(null),
        actual: Array<Flow | null>(SLOTS_PER_DAY).fill(null),
        replans: [],
        deviationReplanned: false,
      };
    });
    this.cursor = 0;
    this.socWh = this.scenario.initialSocWh;
    this.settings = { ...DEFAULT_SETTINGS };
    this.replan(0, 0, 'DAILY');
    if (advanceSlots > 0) this.advance(advanceSlots);
  }

  // ---------------------------------------------------------------- 参照系

  getStatus(): Status {
    const finished = this.cursor >= this.totalSlots;
    const slot = this.cursor % SLOTS_PER_DAY;
    return {
      now: finished ? null : { date: this.currentDay().source.date, slot, time: slotTime(slot) },
      finished,
      socWh: this.socWh,
      socPercent: Math.round((this.socWh / BATTERY.capacityWh) * 1000) / 10,
      reserveWh: this.reserveWh,
      settings: { ...this.settings },
      battery: { ...BATTERY },
      pvCapacityW: PV_CAPACITY_W,
      sellPrice: SELL_PRICE,
    };
  }

  listDays(): DayInfo[] {
    return this.days.map((_, index) => this.dayInfo(index));
  }

  getDay(date: string): DayView {
    if (!isValidDate(date)) throw new EnergyError('INVALID_DATE', '日付は YYYY-MM-DD 形式で指定してください');
    const index = this.days.findIndex((d) => d.source.date === date);
    if (index < 0) throw new EnergyError('UNKNOWN_DATE', `${date} のデータはありません`);
    const day = this.days[index] as DayRecord;
    const info = this.dayInfo(index);
    return {
      ...info,
      slots: day.actual.map((actual, slot) => {
        const plan = day.plan[slot] ?? null;
        return {
          slot,
          time: slotTime(slot),
          price: this.prices[slot] as number,
          status: actual ? 'ACTUAL' : plan ? 'PLANNED' : 'FORECAST',
          forecast: {
            loadWh: day.loadForecast[slot] as number,
            pvWh: day.pvForecast[slot] as number,
            pvOriginalWh: day.pvOriginal[slot] as number,
          },
          plan,
          actual,
        };
      }),
      summary: summarize({
        actual: day.actual,
        plan: day.plan,
        pvOriginalWh: day.pvOriginal,
        prices: this.prices,
        sellPrice: SELL_PRICE,
        projectable: info.state !== 'FUTURE',
      }),
      replans: [...day.replans],
    };
  }

  // ---------------------------------------------------------------- 操作

  updateSettings(input: Partial<Settings>): Settings {
    if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {
      throw new EnergyError('INVALID_REQUEST', '運転モードまたは停電時用の残量を指定してください');
    }
    const mode = input.mode ?? this.settings.mode;
    const reservePercent = input.reservePercent ?? this.settings.reservePercent;
    if (!MODES.includes(mode)) {
      throw new EnergyError('INVALID_MODE', '運転モードは OPTIMIZED / SELF_CONSUMPTION / STANDBY のいずれかです');
    }
    if (!Number.isInteger(reservePercent) || reservePercent < 0 || reservePercent > MAX_RESERVE_PERCENT) {
      throw new EnergyError('INVALID_RESERVE', `停電時用の残量は 0〜${MAX_RESERVE_PERCENT} の整数（%）で指定してください`);
    }
    const changed = mode !== this.settings.mode || reservePercent !== this.settings.reservePercent;
    this.settings = { mode, reservePercent };
    if (changed && this.cursor < this.totalSlots) {
      this.replan(Math.floor(this.cursor / SLOTS_PER_DAY), this.cursor % SLOTS_PER_DAY, 'SETTINGS');
    }
    return { ...this.settings };
  }

  /** 時刻を進め、その間のコマを実績データに対して制御・記録する */
  advance(slots: number): Status {
    if (!Number.isInteger(slots) || slots < 1 || slots > this.totalSlots) {
      throw new EnergyError('INVALID_REQUEST', `進めるコマ数は 1〜${this.totalSlots} の整数で指定してください`);
    }
    if (this.cursor + slots > this.totalSlots) {
      throw new EnergyError('END_OF_DATA', 'データの終わりを超えて時刻を進めることはできません');
    }
    for (let i = 0; i < slots; i++) this.executeSlot();
    return this.getStatus();
  }

  // ---------------------------------------------------------------- 内部処理

  private get totalSlots(): number {
    return this.days.length * SLOTS_PER_DAY;
  }

  private get reserveWh(): number {
    return (BATTERY.capacityWh * this.settings.reservePercent) / 100;
  }

  private currentDay(): DayRecord {
    return this.days[Math.floor(this.cursor / SLOTS_PER_DAY)] as DayRecord;
  }

  private dayInfo(index: number): DayInfo {
    const { date, forecastWeather } = (this.days[index] as DayRecord).source;
    const today = Math.floor(this.cursor / SLOTS_PER_DAY);
    const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';
    return { date, weekday: weekdayOf(date), holiday: isHoliday(date), state, forecastWeather: { ...forecastWeather } };
  }

  private executeSlot(): void {
    const dayIndex = Math.floor(this.cursor / SLOTS_PER_DAY);
    const slot = this.cursor % SLOTS_PER_DAY;
    const day = this.days[dayIndex] as DayRecord;
    const load = day.source.actualLoadWh[slot] as number;
    const pv = day.source.actualPvWh[slot] as number;

    const planned = day.plan[slot] as Flow;
    const action = decideAction(this.settings.mode, planned, load, pv, this.socWh, this.reserveWh, BATTERY);
    const flow = computeFlow(load, pv, action, this.socWh, BATTERY);
    day.actual[slot] = flow;
    this.socWh = flow.socEndWh;
    this.cursor += 1;

    if (slot === SLOTS_PER_DAY - 1) {
      if (this.cursor < this.totalSlots) this.replan(dayIndex + 1, 0, 'DAILY');
      return;
    }
    this.checkDeviation(dayIndex, slot);
  }

  /** 当日の発電量の累積実績が当初予測から大きく外れたら、予測を補正して再計画する（1 日 1 回まで） */
  private checkDeviation(dayIndex: number, slot: number): void {
    const day = this.days[dayIndex] as DayRecord;
    if (day.deviationReplanned) return;
    let actual = 0;
    let forecast = 0;
    for (let i = 0; i <= slot; i++) {
      actual += (day.actual[i] as Flow).pvWh;
      forecast += day.pvOriginal[i] as number;
    }
    if (forecast < DEVIATION_MIN_FORECAST_WH) return;
    if (Math.abs(actual - forecast) * 100 <= DEVIATION_THRESHOLD_PERCENT * forecast) return;
    day.pvForecast = correctPvForecast(day.pvOriginal, slot + 1, actual, forecast);
    day.deviationReplanned = true;
    this.replan(dayIndex, slot + 1, 'DEVIATION');
  }

  private replan(dayIndex: number, fromSlot: number, reason: ReplanReason): void {
    const day = this.days[dayIndex] as DayRecord;
    const flows = planSlots(this.settings.mode, {
      loadWh: day.loadForecast.slice(fromSlot),
      pvWh: day.pvForecast.slice(fromSlot),
      prices: this.prices.slice(fromSlot),
      sellPrice: SELL_PRICE,
      initialSocWh: this.socWh,
      reserveWh: this.reserveWh,
      battery: BATTERY,
    });
    flows.forEach((flow, i) => {
      day.plan[fromSlot + i] = flow;
    });
    day.replans.push({ slot: fromSlot, time: slotTime(fromSlot), reason });
  }
}

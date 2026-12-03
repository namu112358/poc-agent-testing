import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BATTERY, PV_CAPACITY_W, SELL_PRICE, SLOTS_PER_DAY } from '../src/domain/config';
import { EnergyError } from '../src/domain/errors';
import type { ErrorCode } from '../src/domain/errors';
import { clearSkyWh, correctPvForecast, forecastLoad, forecastPv, prices, slotTime } from '../src/domain/forecast';
import { HomeEnergySystem } from '../src/domain/home';
import { defaultScenario } from '../src/domain/scenario';
import { summarize } from '../src/domain/summary';
import type { DayView, Flow, Mode, Settings } from '../src/domain/types';
import { at, expectFlowConsistent, knownBug, makeScenario, sum } from './helpers';

const WEEK = ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06', '2026-06-07'];
const TOTAL_SLOTS = WEEK.length * SLOTS_PER_DAY;
const MODES: readonly Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];

function expectEnergyError(fn: () => unknown, code: ErrorCode): void {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(EnergyError);
  expect((thrown as EnergyError).code).toBe(code);
  expect((thrown as EnergyError).message).not.toBe('');
}

function allDays(home: HomeEnergySystem): DayView[] {
  return home.listDays().map((d) => home.getDay(d.date));
}

function actualFlows(home: HomeEnergySystem): Flow[] {
  return allDays(home).flatMap((d) => d.slots.flatMap((s) => (s.actual ? [s.actual] : [])));
}

/** 2 日間・終日晴れ予報・消費は予測どおりのシナリオ。発電の実績だけ差し替える */
function twoDayHome(actualPvDay1?: number[], actualPvDay2?: number[]): HomeEnergySystem {
  return new HomeEnergySystem(
    makeScenario([
      { date: '2026-06-01', actualPvWh: actualPvDay1 },
      { date: '2026-06-02', actualPvWh: actualPvDay2 },
    ]),
  );
}

const SUNNY_PV = forecastPv({ am: 'SUNNY', pm: 'SUNNY' });
const ZERO_PV = Array<number>(SLOTS_PER_DAY).fill(0);

describe('初期状態', () => {
  it('getStatus は先頭日の 0:00、既定の設定、初期残量を返す', () => {
    const home = new HomeEnergySystem();
    expect(home.getStatus()).toEqual({
      now: { date: '2026-06-01', slot: 0, time: '00:00' },
      finished: false,
      socWh: 5_000,
      socPercent: 50,
      reserveWh: 2_000,
      settings: { mode: 'OPTIMIZED', reservePercent: 20 },
      battery: BATTERY,
      pvCapacityW: PV_CAPACITY_W,
      sellPrice: SELL_PRICE,
    });
  });

  it('getStatus の戻り値を書き換えても内部状態に影響しない', () => {
    const home = new HomeEnergySystem();
    const status = home.getStatus();
    status.settings.mode = 'STANDBY';
    status.settings.reservePercent = 0;
    status.battery.capacityWh = 1;
    expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(home.getStatus().battery).toEqual(BATTERY);
    expect(BATTERY.capacityWh).toBe(10_000);
  });

  it('残量の割合は 0.1% 単位', () => {
    const scenario = (soc: number) => makeScenario([{ date: '2026-06-01' }], soc);
    expect(new HomeEnergySystem(scenario(3_330)).getStatus().socPercent).toBe(33.3);
    expect(new HomeEnergySystem(scenario(1_250)).getStatus().socPercent).toBe(12.5);
    expect(new HomeEnergySystem(scenario(0)).getStatus().socPercent).toBe(0);
    expect(new HomeEnergySystem(scenario(10_000)).getStatus().socPercent).toBe(100);
  });

  it('listDays は 7 日分を返し、先頭日が TODAY、以降は FUTURE', () => {
    const days = new HomeEnergySystem().listDays();
    expect(days.map((d) => d.date)).toEqual(WEEK);
    expect(days.map((d) => d.weekday)).toEqual(['月', '火', '水', '木', '金', '土', '日']);
    expect(days.map((d) => d.holiday)).toEqual([false, false, false, false, false, true, true]);
    expect(days.map((d) => d.state)).toEqual(['TODAY', 'FUTURE', 'FUTURE', 'FUTURE', 'FUTURE', 'FUTURE', 'FUTURE']);
    expect(at(days, 1).forecastWeather).toEqual({ am: 'SUNNY', pm: 'CLOUDY' });
  });

  it('listDays の戻り値を書き換えても内部状態に影響しない', () => {
    const home = new HomeEnergySystem();
    at(home.listDays(), 0).forecastWeather.am = 'RAINY';
    expect(at(home.listDays(), 0).forecastWeather.am).toBe('SUNNY');
  });

  it('当日は全コマが PLANNED で、計画は初期残量から連続している', () => {
    const day = new HomeEnergySystem().getDay('2026-06-01');
    expect(day.slots).toHaveLength(SLOTS_PER_DAY);
    let soc = 5_000;
    day.slots.forEach((slot, index) => {
      expect(slot.slot).toBe(index);
      expect(slot.time).toBe(slotTime(index));
      expect(slot.price).toBe(at(prices(), index));
      expect(slot.status).toBe('PLANNED');
      expect(slot.actual).toBeNull();
      const plan = slot.plan as Flow;
      expect(plan.loadWh).toBe(slot.forecast.loadWh);
      expect(plan.pvWh).toBe(slot.forecast.pvWh);
      expectFlowConsistent(plan, soc);
      soc = plan.socEndWh;
    });
    expect(day.replans).toEqual([{ slot: 0, time: '00:00', reason: 'DAILY' }]);
  });

  it('当日の予測は、標準負荷パターンと天気予報に基づく発電予測', () => {
    const day = new HomeEnergySystem().getDay('2026-06-01');
    expect(day.slots.map((s) => s.forecast.loadWh)).toEqual(forecastLoad('2026-06-01'));
    expect(day.slots.map((s) => s.forecast.pvWh)).toEqual(SUNNY_PV);
    expect(day.slots.map((s) => s.forecast.pvOriginalWh)).toEqual(SUNNY_PV);
  });

  it('休日は休日の負荷パターンで予測する', () => {
    const day = new HomeEnergySystem().getDay('2026-06-06');
    expect(day.holiday).toBe(true);
    expect(day.slots.map((s) => s.forecast.loadWh)).toEqual(forecastLoad('2026-06-06'));
  });

  it('未来日は全コマが FORECAST で、計画・再計画・見込み電気代がない', () => {
    const day = new HomeEnergySystem().getDay('2026-06-02');
    expect(day.state).toBe('FUTURE');
    for (const slot of day.slots) {
      expect(slot.status).toBe('FORECAST');
      expect(slot.plan).toBeNull();
      expect(slot.actual).toBeNull();
    }
    expect(day.replans).toEqual([]);
    expect(day.summary.actualSlots).toBe(0);
    expect(day.summary.projectedCostYen).toBeNull();
    expect(day.summary.selfSufficiencyPercent).toBeNull();
  });

  it('当日は実績がなくても見込み電気代（計画のコスト）が出る', () => {
    const day = new HomeEnergySystem().getDay('2026-06-01');
    expect(day.summary.actualSlots).toBe(0);
    expect(day.summary.costYen).toBe(0);
    const planned = sum(
      day.slots.map((s) => (s.plan as Flow).importWh * s.price - (s.plan as Flow).exportWh * SELL_PRICE),
    );
    expect(day.summary.projectedCostYen).toBe(Math.round(planned / 1000));
  });

  it('同じシナリオからは常に同じ結果になる', () => {
    const a = new HomeEnergySystem();
    const b = new HomeEnergySystem();
    a.advance(100);
    b.advance(100);
    expect(allDays(a)).toEqual(allDays(b));
    expect(a.getStatus()).toEqual(b.getStatus());
  });
});

describe('getDay のエラー', () => {
  it.each(['2026-6-1', '20260601', 'today', '', '2026-02-30', '2026-13-01', '2026-06-01T00:00:00Z'])(
    '日付の形式・値が不正（%j）なら INVALID_DATE',
    (date) => {
      expectEnergyError(() => new HomeEnergySystem().getDay(date), 'INVALID_DATE');
    },
  );

  it.each(['2026-05-31', '2026-06-08', '2025-06-01', '1999-01-01'])(
    'データのない日付（%s）なら UNKNOWN_DATE',
    (date) => {
      expectEnergyError(() => new HomeEnergySystem().getDay(date), 'UNKNOWN_DATE');
    },
  );
});

describe('advance', () => {
  it('進めた分だけ時刻が進む', () => {
    const home = new HomeEnergySystem();
    expect(home.advance(1).now).toEqual({ date: '2026-06-01', slot: 1, time: '00:30' });
    expect(home.advance(25).now).toEqual({ date: '2026-06-01', slot: 26, time: '13:00' });
    expect(home.advance(22).now).toEqual({ date: '2026-06-02', slot: 0, time: '00:00' });
    expect(home.advance(SLOTS_PER_DAY * 2 + 3).now).toEqual({ date: '2026-06-04', slot: 3, time: '01:30' });
  });

  it('戻り値は getStatus と同じ', () => {
    const home = new HomeEnergySystem();
    expect(home.advance(30)).toEqual(home.getStatus());
  });

  it('進めたコマは ACTUAL になり、シナリオの実績（消費・発電）が記録される', () => {
    const scenario = defaultScenario();
    const home = new HomeEnergySystem();
    home.advance(30);
    const day = home.getDay('2026-06-01');
    day.slots.forEach((slot, index) => {
      if (index < 30) {
        expect(slot.status).toBe('ACTUAL');
        expect((slot.actual as Flow).loadWh).toBe(at(at(scenario.days, 0).actualLoadWh, index));
        expect((slot.actual as Flow).pvWh).toBe(at(at(scenario.days, 0).actualPvWh, index));
      } else {
        expect(slot.status).toBe('PLANNED');
        expect(slot.actual).toBeNull();
      }
    });
    expect(day.summary.actualSlots).toBe(30);
  });

  it('実績のあるコマにも計画が残る', () => {
    const home = new HomeEnergySystem();
    const before = home.getDay('2026-06-01').slots.map((s) => s.plan);
    home.advance(10);
    const after = home.getDay('2026-06-01').slots.map((s) => s.plan);
    expect(after.slice(0, 10)).toEqual(before.slice(0, 10));
  });

  it('残量は実績の最後のコマの残量と一致する', () => {
    const home = new HomeEnergySystem();
    const status = home.advance(40);
    const last = at(home.getDay('2026-06-01').slots, 39).actual as Flow;
    expect(status.socWh).toBe(last.socEndWh);
    expect(status.socPercent).toBe(Math.round(last.socEndWh / 10) / 10);
  });

  it('日付が変わると、前日が PAST、当日が TODAY になり、当日の計画（DAILY）が作られる', () => {
    const home = new HomeEnergySystem();
    home.advance(SLOTS_PER_DAY - 1);
    expect(home.listDays().map((d) => d.state).slice(0, 3)).toEqual(['TODAY', 'FUTURE', 'FUTURE']);
    expect(home.getDay('2026-06-02').replans).toEqual([]);

    home.advance(1);
    expect(home.listDays().map((d) => d.state).slice(0, 3)).toEqual(['PAST', 'TODAY', 'FUTURE']);
    const today = home.getDay('2026-06-02');
    expect(today.replans).toEqual([{ slot: 0, time: '00:00', reason: 'DAILY' }]);
    expect(today.slots.every((s) => s.status === 'PLANNED')).toBe(true);
    // 翌日の計画は、前日終了時点の残量から始まる
    const first = at(today.slots, 0).plan as Flow;
    expectFlowConsistent(first, home.getStatus().socWh);
    expect(home.getDay('2026-06-03').slots.every((s) => s.status === 'FORECAST')).toBe(true);
  });

  it('過去日は全コマ ACTUAL で、見込み電気代は実績の電気代と同じ', () => {
    const home = new HomeEnergySystem();
    home.advance(SLOTS_PER_DAY + 5);
    const past = home.getDay('2026-06-01');
    expect(past.state).toBe('PAST');
    expect(past.slots.every((s) => s.status === 'ACTUAL')).toBe(true);
    expect(past.summary.actualSlots).toBe(SLOTS_PER_DAY);
    expect(past.summary.projectedCostYen).toBe(past.summary.costYen);
  });

  it('最後まで進めると finished になり、now は null', () => {
    const home = new HomeEnergySystem();
    const status = home.advance(TOTAL_SLOTS);
    expect(status.finished).toBe(true);
    expect(status.now).toBeNull();
    expect(home.listDays().every((d) => d.state === 'PAST')).toBe(true);
    expect(actualFlows(home)).toHaveLength(TOTAL_SLOTS);
  });

  it('最後の 1 コマ手前までは finished ではない', () => {
    const home = new HomeEnergySystem();
    const status = home.advance(TOTAL_SLOTS - 1);
    expect(status.finished).toBe(false);
    expect(status.now).toEqual({ date: '2026-06-07', slot: 47, time: '23:30' });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, TOTAL_SLOTS + 1, '3', null, undefined, true, [1], {}])(
    'コマ数が 1〜全コマ数の整数でない（%j）なら INVALID_REQUEST',
    (slots) => {
      const home = new HomeEnergySystem();
      expectEnergyError(() => home.advance(slots as number), 'INVALID_REQUEST');
      expect(home.getStatus().now).toEqual({ date: '2026-06-01', slot: 0, time: '00:00' });
    },
  );

  it('データの終わりを超える場合は END_OF_DATA で、1 コマも進まない', () => {
    const home = new HomeEnergySystem();
    home.advance(10);
    const before = allDays(home);
    expectEnergyError(() => home.advance(TOTAL_SLOTS - 9), 'END_OF_DATA');
    expect(home.getStatus().now).toEqual({ date: '2026-06-01', slot: 10, time: '05:00' });
    expect(allDays(home)).toEqual(before);
    // ちょうど終わりまでなら進められる
    expect(home.advance(TOTAL_SLOTS - 10).finished).toBe(true);
  });

  it('終了後にさらに進めようとすると END_OF_DATA', () => {
    const home = new HomeEnergySystem();
    home.advance(TOTAL_SLOTS);
    expectEnergyError(() => home.advance(1), 'END_OF_DATA');
  });

  it('まとめて進めても、分けて進めても結果は同じ', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 60 }), { minLength: 1, maxLength: 5 }), (steps) => {
        const split = new HomeEnergySystem();
        for (const step of steps) split.advance(step);
        const once = new HomeEnergySystem();
        once.advance(sum(steps));
        expect(allDays(split)).toEqual(allDays(once));
        expect(split.getStatus()).toEqual(once.getStatus());
      }),
      { numRuns: 15 },
    );
  });
});

describe('updateSettings', () => {
  it('運転モードだけ変更できる', () => {
    const home = new HomeEnergySystem();
    expect(home.updateSettings({ mode: 'STANDBY' })).toEqual({ mode: 'STANDBY', reservePercent: 20 });
    expect(home.getStatus().settings).toEqual({ mode: 'STANDBY', reservePercent: 20 });
  });

  it('停電時用の残量だけ変更でき、reserveWh に反映される', () => {
    const home = new HomeEnergySystem();
    expect(home.updateSettings({ reservePercent: 35 })).toEqual({ mode: 'OPTIMIZED', reservePercent: 35 });
    expect(home.getStatus().reserveWh).toBe(3_500);
  });

  it('両方を同時に変更できる', () => {
    const home = new HomeEnergySystem();
    expect(home.updateSettings({ mode: 'SELF_CONSUMPTION', reservePercent: 0 })).toEqual({
      mode: 'SELF_CONSUMPTION',
      reservePercent: 0,
    });
    expect(home.getStatus().reserveWh).toBe(0);
  });

  it.each(MODES)('運転モード %s を受け付ける', (mode) => {
    expect(new HomeEnergySystem().updateSettings({ mode }).mode).toBe(mode);
  });

  it.each([0, 1, 20, 49, 50])('停電時用の残量 %d%% を受け付ける', (reservePercent) => {
    expect(new HomeEnergySystem().updateSettings({ reservePercent }).reservePercent).toBe(reservePercent);
  });

  it('戻り値を書き換えても内部状態に影響しない', () => {
    const home = new HomeEnergySystem();
    const settings = home.updateSettings({ reservePercent: 30 });
    settings.reservePercent = 0;
    expect(home.getStatus().settings.reservePercent).toBe(30);
  });

  it.each([{}, { mode: null }, { reservePercent: null }, { mode: undefined, reservePercent: undefined }, { other: 1 }, null, undefined])(
    'どちらも指定されていない（%j）なら INVALID_REQUEST',
    (input) => {
      expectEnergyError(() => new HomeEnergySystem().updateSettings(input as Partial<Settings>), 'INVALID_REQUEST');
    },
  );

  it.each(['ECO', 'optimized', '', 0, 1, true, {}, ['OPTIMIZED']])('運転モードが不正（%j）なら INVALID_MODE', (mode) => {
    const home = new HomeEnergySystem();
    expectEnergyError(() => home.updateSettings({ mode: mode as Mode }), 'INVALID_MODE');
    expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it.each([-1, 51, 100, 20.5, Number.NaN, Number.POSITIVE_INFINITY, '20', true, [20], {}])(
    '停電時用の残量が 0〜50 の整数でない（%j）なら INVALID_RESERVE',
    (reservePercent) => {
      const home = new HomeEnergySystem();
      expectEnergyError(() => home.updateSettings({ reservePercent: reservePercent as number }), 'INVALID_RESERVE');
      expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    },
  );

  it('モードと残量の両方が不正なら INVALID_MODE を優先する', () => {
    expectEnergyError(
      () => new HomeEnergySystem().updateSettings({ mode: 'ECO' as Mode, reservePercent: 99 }),
      'INVALID_MODE',
    );
  });

  it('片方が不正なら、正しいほうも反映しない', () => {
    const home = new HomeEnergySystem();
    expectEnergyError(() => home.updateSettings({ mode: 'STANDBY', reservePercent: 99 }), 'INVALID_RESERVE');
    expectEnergyError(() => home.updateSettings({ mode: 'ECO' as Mode, reservePercent: 30 }), 'INVALID_MODE');
    expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(home.getDay('2026-06-01').replans).toHaveLength(1);
  });

  it('設定が変わると、現在のコマ以降を再計画する（SETTINGS）', () => {
    const home = new HomeEnergySystem();
    home.advance(10);
    const before = home.getDay('2026-06-01');
    home.updateSettings({ mode: 'STANDBY' });
    const after = home.getDay('2026-06-01');
    expect(after.replans).toEqual([
      { slot: 0, time: '00:00', reason: 'DAILY' },
      { slot: 10, time: '05:00', reason: 'SETTINGS' },
    ]);
    // 経過済みのコマの計画・実績はそのまま
    expect(after.slots.slice(0, 10)).toEqual(before.slots.slice(0, 10));
    // 以降は待機の計画に置き換わる
    for (const slot of after.slots.slice(10)) {
      expect(slot.status).toBe('PLANNED');
      expect((slot.plan as Flow).chargeWh).toBe(0);
      expect((slot.plan as Flow).dischargeWh).toBe(0);
      expect((slot.plan as Flow).socEndWh).toBe(home.getStatus().socWh);
    }
  });

  it('停電時用の残量だけの変更でも再計画する', () => {
    const home = new HomeEnergySystem();
    home.advance(3);
    home.updateSettings({ reservePercent: 30 });
    expect(home.getDay('2026-06-01').replans).toEqual([
      { slot: 0, time: '00:00', reason: 'DAILY' },
      { slot: 3, time: '01:30', reason: 'SETTINGS' },
    ]);
  });

  it('値が変わらなければ再計画しない', () => {
    const home = new HomeEnergySystem();
    home.advance(3);
    home.updateSettings({ mode: 'OPTIMIZED' });
    home.updateSettings({ reservePercent: 20 });
    home.updateSettings({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(home.getDay('2026-06-01').replans).toEqual([{ slot: 0, time: '00:00', reason: 'DAILY' }]);
  });

  it('日付が変わった直後の変更は、新しい日のコマ 0 から再計画する', () => {
    const home = new HomeEnergySystem();
    home.advance(SLOTS_PER_DAY);
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    expect(home.getDay('2026-06-01').replans).toEqual([{ slot: 0, time: '00:00', reason: 'DAILY' }]);
    expect(home.getDay('2026-06-02').replans).toEqual([
      { slot: 0, time: '00:00', reason: 'DAILY' },
      { slot: 0, time: '00:00', reason: 'SETTINGS' },
    ]);
  });

  it('終了後も設定は変更でき、再計画は行わない', () => {
    const home = new HomeEnergySystem();
    home.advance(TOTAL_SLOTS);
    const before = allDays(home);
    expect(home.updateSettings({ mode: 'STANDBY', reservePercent: 10 })).toEqual({ mode: 'STANDBY', reservePercent: 10 });
    expect(allDays(home)).toEqual(before);
  });

  it('SELF_CONSUMPTION の計画は、予測に自家消費ルールを適用した見込みになる', () => {
    const home = new HomeEnergySystem();
    home.updateSettings({ mode: 'SELF_CONSUMPTION' });
    const slots = home.getDay('2026-06-01').slots;
    // 夜間（発電なし）: 予測消費 150Wh をそのまま放電
    expect(at(slots, 0).plan).toMatchObject({ dischargeWh: 150, importWh: 0, socEndWh: 4_850 });
    // 5:30〜6:00: 余剰 250 − 150 = 100Wh を充電
    expect(at(slots, 11).plan).toMatchObject({ chargeWh: 100, importWh: 0, exportWh: 0 });
  });
});

describe('運転モードごとの制御（既定シナリオ 1 週間）', () => {
  function runWeek(mode: Mode, reservePercent = 20): HomeEnergySystem {
    const home = new HomeEnergySystem();
    home.updateSettings({ mode, reservePercent });
    home.advance(TOTAL_SLOTS);
    return home;
  }

  it.each(MODES)('%s: 全コマで需給が一致し、残量は 停電時用の残量〜容量 の範囲で連続する', (mode) => {
    const home = runWeek(mode);
    let soc = 5_000;
    for (const flow of actualFlows(home)) {
      expectFlowConsistent(flow, soc);
      expect(flow.socEndWh).toBeGreaterThanOrEqual(2_000);
      soc = flow.socEndWh;
    }
    expect(home.getStatus().socWh).toBe(soc);
  });

  it('STANDBY: 充放電せず、残量が変わらず、電気代は蓄電池なしの場合と同じ', () => {
    const home = runWeek('STANDBY');
    for (const flow of actualFlows(home)) {
      expect(flow.chargeWh).toBe(0);
      expect(flow.dischargeWh).toBe(0);
      expect(flow.socEndWh).toBe(5_000);
    }
    for (const day of allDays(home)) {
      expect(day.summary.costYen).toBe(day.summary.baselineCostYen);
      expect(day.summary.savingYen).toBe(0);
    }
  });

  it('SELF_CONSUMPTION: 余剰のあるコマだけ充電し、不足のあるコマだけ放電し、蓄電池から売電しない', () => {
    const home = runWeek('SELF_CONSUMPTION');
    const flows = actualFlows(home);
    for (const flow of flows) {
      if (flow.chargeWh > 0) expect(flow.pvWh).toBeGreaterThan(flow.loadWh);
      if (flow.dischargeWh > 0) {
        expect(flow.loadWh).toBeGreaterThan(flow.pvWh);
        expect(flow.exportWh).toBe(0);
        expect(flow.dischargeWh).toBeLessThanOrEqual(flow.loadWh - flow.pvWh);
      }
    }
    expect(sum(flows.map((f) => f.chargeWh))).toBeGreaterThan(0);
    expect(sum(flows.map((f) => f.dischargeWh))).toBeGreaterThan(0);
  });

  it('OPTIMIZED: 実績の充放電は、そのコマの計画の範囲内', () => {
    const home = runWeek('OPTIMIZED');
    for (const day of allDays(home)) {
      for (const slot of day.slots) {
        const plan = slot.plan as Flow;
        const actual = slot.actual as Flow;
        expect(actual.chargeWh).toBeLessThanOrEqual(plan.chargeWh);
        expect(actual.dischargeWh).toBeLessThanOrEqual(plan.dischargeWh);
      }
    }
  });

  it('OPTIMIZED / SELF_CONSUMPTION は、蓄電池なしの場合より 1 週間の電気代が安い', () => {
    const cost = (home: HomeEnergySystem) => sum(allDays(home).map((d) => d.summary.costYen));
    const standby = cost(runWeek('STANDBY'));
    expect(cost(runWeek('OPTIMIZED'))).toBeLessThan(standby);
    expect(cost(runWeek('SELF_CONSUMPTION'))).toBeLessThan(standby);
  });

  it.each<[Mode]>([['OPTIMIZED'], ['SELF_CONSUMPTION']])(
    '%s: 停電時用の残量が現在の残量以上なら放電しない',
    (mode) => {
      const home = new HomeEnergySystem();
      home.updateSettings({ mode, reservePercent: 50 });
      home.advance(10); // 夜間（発電なし）
      for (const flow of actualFlows(home)) expect(flow.dischargeWh).toBe(0);
      expect(home.getStatus().socWh).toBeGreaterThanOrEqual(5_000);
    },
  );

  it('停電時用の残量が 0 なら、残量を使い切るまで放電できる', () => {
    const home = runWeek('SELF_CONSUMPTION', 0);
    const minSoc = Math.min(...actualFlows(home).map((f) => f.socEndWh));
    expect(minSoc).toBeGreaterThanOrEqual(0);
    expect(minSoc).toBeLessThan(2_000);
  });

  it('途中でモードを切り替えると、以降のコマは新しいモードで制御される', () => {
    const home = new HomeEnergySystem();
    home.advance(20);
    home.updateSettings({ mode: 'STANDBY' });
    const soc = home.getStatus().socWh;
    home.advance(60);
    const flows = actualFlows(home).slice(20);
    expect(flows).toHaveLength(60);
    for (const flow of flows) {
      expect(flow.chargeWh + flow.dischargeWh).toBe(0);
      expect(flow.socEndWh).toBe(soc);
    }
  });

  // 不具合（clampPlannedAction）: 実際の発電が予測より多いコマで、計画どおり放電した分が売電に回る。
  knownBug('OPTIMIZED: 蓄電池の放電を売電に回さない', () => {
    const home = runWeek('OPTIMIZED');
    const exporting = actualFlows(home).filter((f) => f.dischargeWh > 0 && f.exportWh > 0);
    expect(exporting).toEqual([]);
  });

  // 不具合（optimize が reserveWh を無視）: 計画上は停電時用の残量を割り込んで放電する。
  knownBug('OPTIMIZED: 計画の残量は停電時用の残量を下回らない', () => {
    const home = new HomeEnergySystem();
    home.updateSettings({ reservePercent: 50 }); // 現在の残量 5000Wh = 停電時用の残量
    for (const slot of home.getDay('2026-06-01').slots) {
      expect((slot.plan as Flow).socEndWh).toBeGreaterThanOrEqual(5_000);
    }
  });
});

describe('集計（getDay.summary）', () => {
  it('コマの内容から summarize で計算した結果と一致する', () => {
    const home = new HomeEnergySystem();
    home.advance(SLOTS_PER_DAY + 20);
    for (const day of allDays(home)) {
      expect(day.summary).toEqual(
        summarize({
          actual: day.slots.map((s) => s.actual),
          plan: day.slots.map((s) => s.plan),
          pvOriginalWh: day.slots.map((s) => s.forecast.pvOriginalWh),
          prices: day.slots.map((s) => s.price),
          sellPrice: SELL_PRICE,
          projectable: day.state !== 'FUTURE',
        }),
      );
    }
  });

  it('1 日の消費・発電の合計はシナリオの実績の合計と一致する', () => {
    const scenario = defaultScenario();
    const home = new HomeEnergySystem();
    home.advance(TOTAL_SLOTS);
    scenario.days.forEach((source) => {
      const summary = home.getDay(source.date).summary;
      expect(summary.loadWh).toBe(sum(source.actualLoadWh));
      expect(summary.pvWh).toBe(sum(source.actualPvWh));
      expect(summary.actualSlots).toBe(SLOTS_PER_DAY);
    });
  });
});

describe('ずれ検知による再計画（DEVIATION）', () => {
  // 終日晴れ予報の累積予測: コマ 10〜13 = 70, 320, 740, 1310（コマ 13 で初めて 1000Wh 以上になる）
  const deviations = (home: HomeEnergySystem, date: string) =>
    home.getDay(date).replans.filter((r) => r.reason === 'DEVIATION');

  it('実績が予測どおりなら再計画しない', () => {
    const home = twoDayHome();
    home.advance(SLOTS_PER_DAY * 2);
    expect(deviations(home, '2026-06-01')).toEqual([]);
    expect(deviations(home, '2026-06-02')).toEqual([]);
  });

  it('累積予測が 1000Wh 未満のうちは、実績が大きく外れていても再計画しない', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(13); // コマ 12 まで実行（累積予測 740Wh、実績 0Wh）
    expect(deviations(home, '2026-06-01')).toEqual([]);
    expect(home.getDay('2026-06-01').slots.map((s) => s.forecast.pvWh)).toEqual(SUNNY_PV);
  });

  it('累積予測が 1000Wh 以上で実績が 30% 以上外れると、次のコマから再計画する', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(14); // コマ 13 まで実行（累積予測 1310Wh、実績 0Wh）
    expect(home.getDay('2026-06-01').replans).toEqual([
      { slot: 0, time: '00:00', reason: 'DAILY' },
      { slot: 14, time: '07:00', reason: 'DEVIATION' },
    ]);
  });

  it('再計画後、以降のコマの発電予測が補正され、当初予測は残る', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(14);
    const slots = home.getDay('2026-06-01').slots;
    expect(slots.map((s) => s.forecast.pvOriginalWh)).toEqual(SUNNY_PV);
    expect(slots.slice(0, 14).map((s) => s.forecast.pvWh)).toEqual(SUNNY_PV.slice(0, 14));
    // 実績 0 ÷ 予測 1310 を掛けるので、以降はすべて 0
    expect(sum(slots.slice(14).map((s) => s.forecast.pvWh))).toBe(0);
  });

  it('再計画後の計画は、補正後の予測と現在の残量に基づく', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(14);
    let soc = home.getStatus().socWh;
    for (const slot of home.getDay('2026-06-01').slots.slice(14)) {
      const plan = slot.plan as Flow;
      expect(plan.pvWh).toBe(slot.forecast.pvWh);
      expect(plan.loadWh).toBe(slot.forecast.loadWh);
      expectFlowConsistent(plan, soc);
      soc = plan.socEndWh;
    }
  });

  it('ずれがちょうど 30% なら再計画する', () => {
    // コマ 13 の実績を 570 → 177 にすると、累積の差は 393Wh = 1310Wh × 30%
    const pv = [...SUNNY_PV];
    pv[13] = 177;
    const home = twoDayHome(pv);
    home.advance(14);
    expect(deviations(home, '2026-06-01')).toEqual([{ slot: 14, time: '07:00', reason: 'DEVIATION' }]);
  });

  it('ずれが 30% にわずかに届かなければ再計画しない', () => {
    // 累積の差は 392Wh（29.9%）
    const pv = [...SUNNY_PV];
    pv[13] = 178;
    const home = twoDayHome(pv);
    home.advance(SLOTS_PER_DAY);
    expect(deviations(home, '2026-06-01')).toEqual([]);
  });

  it('実績が予測を上回る方向のずれでも再計画し、補正後の予測は晴天時の発電量を上限とする', () => {
    // くもり予報の累積予測: コマ 10〜15 = 30, 140, 330, 580, 900, 1290
    const cloudy = { am: 'CLOUDY', pm: 'CLOUDY' } as const;
    const home = new HomeEnergySystem(makeScenario([{ date: '2026-06-01', forecast: cloudy, actualPvWh: SUNNY_PV }]));
    home.advance(16);
    const day = home.getDay('2026-06-01');
    expect(day.replans.filter((r) => r.reason === 'DEVIATION')).toEqual([{ slot: 16, time: '08:00', reason: 'DEVIATION' }]);
    const original = forecastPv(cloudy);
    const actual = sum(SUNNY_PV.slice(0, 16));
    expect(actual).toBe(2_900);
    expect(day.slots.map((s) => s.forecast.pvWh)).toEqual(correctPvForecast(original, 16, actual, 1_290));
    // コマ 16: 450 × 2900 ÷ 1290 ≒ 1010 → 晴天時の 1000Wh で頭打ち
    expect(at(day.slots, 16).forecast.pvWh).toBe(1_000);
    day.slots.forEach((slot, index) => {
      expect(slot.forecast.pvWh).toBeLessThanOrEqual(Math.max(clearSkyWh(index), at(original, index)));
      expect(slot.forecast.pvOriginalWh).toBe(at(original, index));
    });
  });

  it('ずれによる再計画は 1 日 1 回まで', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(SLOTS_PER_DAY);
    expect(deviations(home, '2026-06-01')).toHaveLength(1);
  });

  it('翌日はあらためて判定する', () => {
    const home = twoDayHome(ZERO_PV, ZERO_PV);
    home.advance(SLOTS_PER_DAY * 2);
    expect(deviations(home, '2026-06-01')).toEqual([{ slot: 14, time: '07:00', reason: 'DEVIATION' }]);
    expect(deviations(home, '2026-06-02')).toEqual([{ slot: 14, time: '07:00', reason: 'DEVIATION' }]);
  });

  it('前日のずれは翌日の予測に持ち越さない', () => {
    const home = twoDayHome(ZERO_PV);
    home.advance(SLOTS_PER_DAY);
    expect(home.getDay('2026-06-02').slots.map((s) => s.forecast.pvWh)).toEqual(SUNNY_PV);
  });

  it.each(MODES)('%s でもずれを検知する', (mode) => {
    const home = twoDayHome(ZERO_PV);
    home.updateSettings({ mode, reservePercent: 10 });
    home.advance(20);
    expect(deviations(home, '2026-06-01')).toEqual([{ slot: 14, time: '07:00', reason: 'DEVIATION' }]);
  });

  it('既定シナリオでは、予報が外れる 6/3 と 6/5 だけ再計画が入る', () => {
    const home = new HomeEnergySystem();
    home.advance(TOTAL_SLOTS);
    const byDate = Object.fromEntries(WEEK.map((date) => [date, deviations(home, date).map((r) => r.time)]));
    expect(byDate).toEqual({
      '2026-06-01': [],
      '2026-06-02': [],
      '2026-06-03': ['07:00'],
      '2026-06-04': [],
      '2026-06-05': ['10:00'],
      '2026-06-06': [],
      '2026-06-07': [],
    });
  });
});

describe('reset', () => {
  it('時刻・残量・設定・実績・再計画の履歴を初期状態に戻す', () => {
    const fresh = new HomeEnergySystem();
    const home = new HomeEnergySystem();
    home.updateSettings({ mode: 'SELF_CONSUMPTION', reservePercent: 40 });
    home.advance(130);
    home.reset();
    expect(home.getStatus()).toEqual(fresh.getStatus());
    expect(home.listDays()).toEqual(fresh.listDays());
    expect(allDays(home)).toEqual(allDays(fresh));
  });

  it('終了後でもリセットできる', () => {
    const home = new HomeEnergySystem();
    home.advance(TOTAL_SLOTS);
    home.reset();
    expect(home.getStatus().finished).toBe(false);
    expect(home.advance(1).now).toEqual({ date: '2026-06-01', slot: 1, time: '00:30' });
  });

  it('コマ数を指定すると、初期状態からその数だけ進めた状態になる', () => {
    const expected = new HomeEnergySystem();
    expected.advance(2 * SLOTS_PER_DAY + 26);
    const home = new HomeEnergySystem();
    home.updateSettings({ mode: 'STANDBY' });
    home.advance(5);
    home.reset(2 * SLOTS_PER_DAY + 26);
    expect(home.getStatus()).toEqual(expected.getStatus());
    expect(home.getStatus().now).toEqual({ date: '2026-06-03', slot: 26, time: '13:00' });
    expect(allDays(home)).toEqual(allDays(expected));
  });

  it('コマ数に全コマ数を超える値を指定すると INVALID_REQUEST', () => {
    expectEnergyError(() => new HomeEnergySystem().reset(TOTAL_SLOTS + 1), 'INVALID_REQUEST');
  });
});

describe('任意の操作列に対する不変条件', () => {
  type Op = { kind: 'advance'; slots: number } | { kind: 'mode'; mode: Mode } | { kind: 'reserve'; percent: number };
  const opArb: fc.Arbitrary<Op> = fc.oneof(
    { weight: 3, arbitrary: fc.record({ kind: fc.constant('advance' as const), slots: fc.integer({ min: 1, max: 40 }) }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant('mode' as const), mode: fc.constantFrom(...MODES) }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant('reserve' as const), percent: fc.integer({ min: 0, max: 50 }) }) },
  );

  it('時刻・コマの状態・残量の連鎖・集計が常に整合する', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 12 }), (ops) => {
        const home = new HomeEnergySystem();
        let advanced = 0;
        for (const op of ops) {
          if (op.kind === 'advance') {
            const reserveWh = home.getStatus().reserveWh;
            const socBefore = home.getStatus().socWh;
            home.advance(op.slots);
            // このあいだに放電したコマは、その時点の停電時用の残量を割らない
            const flows = actualFlows(home).slice(advanced);
            for (const flow of flows) {
              if (flow.dischargeWh > 0) expect(flow.socEndWh).toBeGreaterThanOrEqual(reserveWh);
            }
            expect(flows).toHaveLength(op.slots);
            expect(socBefore).toBeGreaterThanOrEqual(0);
            advanced += op.slots;
          } else if (op.kind === 'mode') {
            home.updateSettings({ mode: op.mode });
          } else {
            home.updateSettings({ reservePercent: op.percent });
          }
        }

        const status = home.getStatus();
        const today = Math.floor(advanced / SLOTS_PER_DAY);
        const slotOfDay = advanced % SLOTS_PER_DAY;
        expect(status.finished).toBe(false);
        expect(status.now).toEqual({ date: at(WEEK, today), slot: slotOfDay, time: slotTime(slotOfDay) });
        expect(status.reserveWh).toBe((BATTERY.capacityWh * status.settings.reservePercent) / 100);

        let soc = 5_000;
        allDays(home).forEach((day, dayIndex) => {
          expect(day.state).toBe(dayIndex < today ? 'PAST' : dayIndex === today ? 'TODAY' : 'FUTURE');
          day.slots.forEach((slot, index) => {
            const global = dayIndex * SLOTS_PER_DAY + index;
            if (global < advanced) {
              expect(slot.status).toBe('ACTUAL');
              expectFlowConsistent(slot.actual as Flow, soc);
              soc = (slot.actual as Flow).socEndWh;
            } else if (dayIndex === today) {
              expect(slot.status).toBe('PLANNED');
              expect(slot.actual).toBeNull();
              expect((slot.plan as Flow).pvWh).toBe(slot.forecast.pvWh);
              expect((slot.plan as Flow).loadWh).toBe(slot.forecast.loadWh);
            } else {
              expect(slot.status).toBe('FORECAST');
              expect(slot.plan).toBeNull();
            }
          });
          expect(day.summary.actualSlots).toBe(Math.min(SLOTS_PER_DAY, Math.max(0, advanced - dayIndex * SLOTS_PER_DAY)));
          expect(day.summary.projectedCostYen === null).toBe(dayIndex > today);
          // 再計画の履歴: 当日・過去日は DAILY で始まり、DEVIATION は 1 日 1 回まで、コマは昇順
          if (dayIndex <= today) expect(at(day.replans, 0)).toEqual({ slot: 0, time: '00:00', reason: 'DAILY' });
          else expect(day.replans).toEqual([]);
          expect(day.replans.filter((r) => r.reason === 'DAILY').length).toBeLessThanOrEqual(1);
          expect(day.replans.filter((r) => r.reason === 'DEVIATION').length).toBeLessThanOrEqual(1);
          const replanSlots = day.replans.map((r) => r.slot);
          expect([...replanSlots].sort((a, b) => a - b)).toEqual(replanSlots);
          for (const replan of day.replans) expect(replan.time).toBe(slotTime(replan.slot));
        });
        expect(status.socWh).toBe(soc);
      }),
      { numRuns: 25 },
    );
  });
});

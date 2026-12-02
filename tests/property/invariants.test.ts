// 「どのコマでも」成り立つ性質（NUM-01、EQP-02・05、FLW-02・04、EXE-04）
//
// ランダムな実績（10 Wh 単位、消費 0〜3000、発電 0〜2500）で 7 日分 336 コマを実行する。
// 実行は 1 組あたり数十 ms かかるため、固定 seed で作った組を 1 度だけ実行し、
// 各ケースはその結果に対して性質を調べる。
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HomeEnergySystem } from '../../src/domain/home';
import type { DayView, Flow, Mode, Scenario } from '../../src/domain/types';
import { makeScenario } from '../helpers/scenario';
import { CAPACITY_WH, SPEC_DAYS } from '../helpers/spec';

const SEED = 20260601;
const MODES: Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];

const modeArb = fc.constantFrom(...MODES);
const reserveArb = fc.integer({ min: 0, max: 50 });
const wh10 = (max: number, length: number) =>
  fc.array(fc.integer({ min: 0, max: max / 10 }), { minLength: length, maxLength: length }).map((v) => v.map((x) => x * 10));

interface Run {
  mode: Mode;
  reservePercent: number;
  load: number[];
  pv: number[];
  /** 途中の設定変更（通しのコマ番号の昇順） */
  changes: { at: number; mode: Mode; reservePercent: number }[];
}

const runArb: fc.Arbitrary<Run> = fc.record({
  mode: modeArb,
  reservePercent: reserveArb,
  load: wh10(3000, 336),
  pv: wh10(2500, 336),
  changes: fc
    .array(fc.record({ at: fc.integer({ min: 1, max: 335 }), mode: modeArb, reservePercent: reserveArb }), {
      maxLength: 3,
    })
    .map((list) => [...list].sort((a, b) => a.at - b.at)),
});

function scenarioOf(run: Run): Scenario {
  return {
    initialSocWh: 5000,
    days: SPEC_DAYS.map((day, index) => ({
      date: day.date,
      forecastWeather: { am: day.am, pm: day.pm },
      actualLoadWh: run.load.slice(index * 48, index * 48 + 48),
      actualPvWh: run.pv.slice(index * 48, index * 48 + 48),
    })),
  };
}

interface Executed {
  run: Run;
  /** 実行済みの全コマの実績（336 件） */
  actual: Flow[];
  /** 実行済みの全コマに残った計画 */
  plans: Flow[];
}

function execute(run: Run, slots: number, withChanges: boolean): Executed {
  const home = new HomeEnergySystem(scenarioOf(run));
  home.updateSettings({ mode: run.mode, reservePercent: run.reservePercent });
  let done = 0;
  for (const change of withChanges ? run.changes : []) {
    if (change.at >= slots) break;
    if (change.at > done) home.advance(change.at - done);
    done = change.at;
    home.updateSettings({ mode: change.mode, reservePercent: change.reservePercent });
  }
  home.advance(slots - done);
  const actual: Flow[] = [];
  const plans: Flow[] = [];
  for (const { date } of home.listDays()) {
    for (const slot of home.getDay(date).slots) {
      if (slot.actual) actual.push(slot.actual);
      if (slot.plan) plans.push(slot.plan);
    }
  }
  return { run, actual, plans };
}

// 336 コマを途中の設定変更つきで実行した結果（TC-EQP-004・016、TC-FLW-007・010 が共有する）
const RUNS = 25;
let full: Executed[] | null = null;
function fullRuns(): Executed[] {
  full ??= fc.sample(runArb, { seed: SEED, numRuns: RUNS }).map((run) => execute(run, 336, true));
  return full;
}

describe('どのコマでも成り立つ性質', () => {
  it('TC-NUM-001 [NUM-01][FCT-03][FCT-05] 予測値がすべて整数かつ 10 Wh 単位', () => {
    const home = new HomeEnergySystem();
    const days = home.listDays();
    expect(days).toHaveLength(7);
    for (const { date } of days) {
      const day = home.getDay(date);
      expect(day.slots).toHaveLength(48);
      for (const { forecast } of day.slots) {
        for (const value of [forecast.loadWh, forecast.pvWh, forecast.pvOriginalWh]) {
          expect(Number.isInteger(value)).toBe(true);
          expect(value % 10).toBe(0);
          expect(value).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('TC-NUM-002 [NUM-01][EQP-04] 実行後の電力量がすべて整数で、残量が 10 Wh 単位', () => {
    fc.assert(
      fc.property(runArb, (run) => {
        const { actual } = execute(run, 48, false);
        expect(actual).toHaveLength(48);
        for (const f of actual) {
          for (const value of [f.importWh, f.exportWh, f.chargeWh, f.dischargeWh, f.socEndWh]) {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
          }
          expect(f.socEndWh % 10).toBe(0);
        }
      }),
      { seed: SEED, numRuns: 50 },
    );
  });

  it('TC-EQP-004 [EQP-02] どのコマでも 0 ≤ 残量 ≤ 10000（途中で設定を変えても）', () => {
    for (const { actual } of fullRuns()) {
      expect(actual).toHaveLength(336);
      for (const f of actual) {
        expect(f.socEndWh).toBeGreaterThanOrEqual(0);
        expect(f.socEndWh).toBeLessThanOrEqual(CAPACITY_WH);
      }
    }
  });

  it('TC-EQP-016 [EQP-05] 実績・計画のどのコマでも充電と放電が同時に起きない', () => {
    for (const { actual, plans } of fullRuns()) {
      expect(plans).toHaveLength(336);
      for (const f of [...actual, ...plans]) {
        expect(f.chargeWh > 0 && f.dischargeWh > 0).toBe(false);
      }
    }
  });

  it('TC-FLW-007 [FLW-02] どのコマでも 消費 + 充電量 + 売電量 = 発電 + 放電量 + 買電量', () => {
    for (const { run, actual } of fullRuns()) {
      actual.forEach((f, index) => {
        // 記録された消費・発電は与えた実績と同じ
        expect(f.loadWh).toBe(run.load[index]);
        expect(f.pvWh).toBe(run.pv[index]);
        expect(f.loadWh + f.chargeWh + f.exportWh).toBe(f.pvWh + f.dischargeWh + f.importWh);
        // FLW-01: 買電と売電が同時に正にならない
        expect(f.importWh > 0 && f.exportWh > 0).toBe(false);
      });
    }
  });

  it('TC-FLW-010 [FLW-04] 放電量が不足を超えず、放電したコマに売電がない', () => {
    for (const { actual } of fullRuns()) {
      for (const f of actual) {
        expect(f.dischargeWh).toBeLessThanOrEqual(Math.max(f.loadWh - f.pvWh, 0));
        if (f.dischargeWh > 0) expect(f.exportWh).toBe(0);
      }
    }
  });

  it('TC-FLW-008 [FLW-02][OPT-05] 計画の各コマでも予測に対して電力の収支が合う', () => {
    fc.assert(
      fc.property(modeArb, reserveArb, fc.integer({ min: 0, max: 47 }), (mode, reservePercent, advance) => {
        const home = new HomeEnergySystem(makeScenario(1));
        if (advance > 0) home.advance(advance);
        home.updateSettings({ mode, reservePercent });
        const day: DayView = home.getDay('2026-06-01');
        const planned = day.slots.filter((s) => s.status === 'PLANNED');
        expect(planned).toHaveLength(48 - advance);
        for (const { forecast, plan } of planned) {
          if (!plan) throw new Error('PLANNED のコマに計画がありません');
          expect(forecast.loadWh + plan.chargeWh + plan.exportWh).toBe(forecast.pvWh + plan.dischargeWh + plan.importWh);
          expect(plan.loadWh).toBe(forecast.loadWh);
          expect(plan.pvWh).toBe(forecast.pvWh);
        }
      }),
      { seed: SEED, numRuns: 60 },
    );
  });

  it('TC-EXE-020 [EXE-04] まとめて進めても 1 コマずつ進めても同じ結果になる', () => {
    const scenario = makeScenario(3);
    const snapshot = (home: HomeEnergySystem) => ({
      status: home.getStatus(),
      days: home.listDays().map(({ date }) => {
        const day = home.getDay(date);
        return { ...day, replans: day.replans.map((r) => [r.slot, r.reason]) };
      }),
    });
    fc.assert(
      fc.property(modeArb, reserveArb, fc.integer({ min: 1, max: 100 }), (mode, reservePercent, n) => {
        const atOnce = new HomeEnergySystem(scenario);
        atOnce.updateSettings({ mode, reservePercent });
        atOnce.advance(n);

        const oneByOne = new HomeEnergySystem(scenario);
        oneByOne.updateSettings({ mode, reservePercent });
        for (let i = 0; i < n; i++) oneByOne.advance(1);

        expect(snapshot(oneByOne)).toEqual(snapshot(atOnce));
        const now = atOnce.getStatus().now;
        expect(now).toEqual({ date: SPEC_DAYS[Math.floor(n / 48)]?.date, slot: n % 48, time: now?.time });
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});

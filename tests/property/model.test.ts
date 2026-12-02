// モデルベーステスト: 操作列 M（docs/test-design/viewpoints.md 4 章）
//
// 時刻の進行・設定の変更・初期化をランダムな順序で実行し、1 操作ごとに不変条件を確かめる。
// 参照モデルとコマンドは tests/helpers/model.ts。ケースごとに、確かめる不変条件（verify）だけが違う。
// 期待値はすべて仕様書の式から求め、残量・実績・計画は応答から読んで式で検算する。
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Flow } from '../../src/domain/types';
import { contractErrors } from '../helpers/contract';
import {
  actualSlots,
  allSlots,
  bodiesOf,
  commandsArb,
  dateOf,
  newModel,
  newReal,
  takeSnapshot,
  timeOf,
  TOTAL_SLOTS,
  type Model,
  type Real,
  type Snapshot,
  type StepContext,
} from '../helpers/model';
import { at, CAPACITY_WH, MAX_CHARGE_WH, MAX_DISCHARGE_WH, sum } from '../helpers/spec';

const SEED = 20260602;
const NUM_RUNS = 100;

type Verify = (ctx: StepContext) => void;
type After = (real: Real, initial: Snapshot) => Promise<void>;

/** ランダムな操作列を実行し、1 操作ごとに verify を呼ぶ。after は操作列の後に 1 度だけ呼ぶ */
async function runModel(verify: Verify, after?: After) {
  await fc.assert(
    fc.asyncProperty(commandsArb, async (commands) => {
      const real = await newReal(verify);
      const initial = real.snap;
      await fc.asyncModelRun(() => ({ model: newModel(), real }), commands);
      if (after) await after(real, initial);
    }),
    { seed: SEED, numRuns: NUM_RUNS },
  );
}

// 操作列の実行（1 操作ごとに状態と 7 日分の明細を取得する）は 100 本で十数秒かかる。
// ケースごとにくり返さず、全ケースの不変条件を 1 回の実行でまとめて確かめ、ケースごとに最初の違反を控える。
// 違反があったケースは、そのケースの不変条件だけで実行し直し、fast-check に操作列を縮小させて報告する。
const registry = new Map<string, { verify: Verify; after?: After }>();
const failures = new Map<string, unknown>();
let shared: Promise<void> | undefined;

function sharedRun(): Promise<void> {
  shared ??= runModel(
    (ctx) => {
      for (const [id, entry] of registry) {
        if (failures.has(id)) continue;
        try {
          entry.verify(ctx);
        } catch (error) {
          failures.set(id, error);
        }
      }
    },
    async (real, initial) => {
      for (const [id, entry] of registry) {
        if (!entry.after || failures.has(id)) continue;
        try {
          await entry.after(real, initial);
        } catch (error) {
          failures.set(id, error);
        }
      }
    },
  );
  return shared;
}

/** 操作列 M のケースを 1 件登録する。reached は、不変条件の対象が 1 度は現れたことの確認 */
function modelIt(name: string, verify: Verify, options: { after?: After; reached?: () => void } = {}) {
  const id = name.slice(0, name.indexOf(' '));
  registry.set(id, { verify, after: options.after });
  it(name, async () => {
    await sharedRun();
    if (failures.has(id)) {
      await runModel(verify, options.after);
      throw failures.get(id);
    }
    options.reached?.();
  });
}

/** 実行済みのコマを順にたどり、開始時の残量（最初は 5000、以降は直前のコマの終了時の残量）を付ける */
function walk(snap: Snapshot): { index: number; start: number; actual: Flow; plan: Flow | null }[] {
  let soc = 5000;
  return actualSlots(snap).map(({ index, view }) => {
    if (view.actual === null) throw new Error(`ACTUAL のコマ ${index} に実績がない`);
    const start = soc;
    soc = view.actual.socEndWh;
    return { index, start, actual: view.actual, plan: view.plan };
  });
}

/** CTL-01: 受入可能量 */
const room = (soc: number) => Math.floor((CAPACITY_WH - soc) / 90) * 100;

/** 記録 1 と実行済みのコマを対応づける。件数が合わなければモデルと実機がずれている */
function withSettings(ctx: StepContext) {
  const steps = walk(ctx.after);
  expect(steps.map((s) => s.index)).toEqual(ctx.model.executed.map((_, i) => i));
  return steps.map((s) => ({ ...s, settings: at(ctx.model.executed, s.index) }));
}

describe('操作列 M: 操作の成否と状態', () => {
  modelIt('TC-EXE-021 [EXE-02][EXE-03][SET-05][SET-06][API-09] 各操作の成否とエラーコードが参照モデルの判定と一致する', ({ response, verdict, label }) => {
      const body = response.body as { error?: { code?: unknown } } | null;
      expect({ label, status: response.status, code: body?.error?.code ?? null }).toEqual({ label, ...verdict });
  });

  {
    modelIt('TC-EXE-022 [EXE-01][EXE-06][EXE-07][SET-03][API-04] 状態が参照モデルと一致する', ({ kind, response, verdict, after, model }) => {
      const status = after.status.body;
      const finished = model.p === TOTAL_SLOTS;
      const slot = model.p % 48;
      expect(status.now).toEqual(
        finished ? null : { date: dateOf(Math.floor(model.p / 48)), slot, time: timeOf(slot) },
      );
      expect(status.finished).toBe(finished);
      expect(status.settings).toEqual({ mode: model.mode, reservePercent: model.reservePercent });
      expect(status.reserveWh).toBe(model.reservePercent * 100);
      if (verdict.status !== 200) return;
      if (kind === 'settings') {
        expect(response.body).toEqual({ mode: model.mode, reservePercent: model.reservePercent });
      } else {
        expect(response.body).toEqual(status);
      }
    });
  }

  {
    let rejected = 0;
    modelIt(
      'TC-EXE-023 [EXE-02][EXE-03][SET-07][API-09] 拒否された操作は状態・明細・計画を何も変えない',
      ({ verdict, before, after }) => {
        if (verdict.status === 200) return;
        rejected++;
        expect(bodiesOf(after)).toEqual(bodiesOf(before));
      },
      { reached: () => expect(rejected).toBeGreaterThan(0) },
    );
  }

  {
    modelIt('TC-EXE-024 [EXE-04][PLN-10] 実行済みのコマの実績と計画が後の操作で変わらない', ({ kind, verdict, before, after, modelBefore }) => {
      if (verdict.status !== 200 || kind === 'reset') return;
      const done = actualSlots(before);
      expect(done).toHaveLength(modelBefore.p);
      const later = allSlots(after);
      expect(done.map((s) => ({ actual: at(later, s.index).view.actual, plan: at(later, s.index).view.plan }))).toEqual(
        done.map((s) => ({ actual: s.view.actual, plan: s.view.plan })),
      );
    });
  }

  modelIt(
    'TC-EXE-025 [EXE-07][EXE-01] どんな操作列のあとでも、初期化すると同じ初期状態に戻る',
    () => {},
    {
      after: async (real, initial) => {
        const reset = await real.client.reset();
        expect(reset.status).toBe(200);
        const snap = await takeSnapshot(real.client);
        expect(snap.status.body.now).toEqual({ date: '2026-06-01', slot: 0, time: '00:00' });
        expect(snap.status.body.socWh).toBe(5000);
        expect(snap.status.body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
        expect(snap.status.body.reserveWh).toBe(2000);
        expect(bodiesOf(snap)).toEqual(bodiesOf(initial));
      },
    },
  );

  // 操作列のあとに 336 コマまでの実行を 2 回行うので、このケースだけ本数を 30 にする（設計に本数の指定はない）
  it('TC-EXE-026 [EXE-07][API-09] コマ数を指定した初期化は、初期化してからその数だけ進めた場合と同じ状態になる', async () => {
    await fc.assert(
      fc.asyncProperty(commandsArb, fc.integer({ min: 1, max: TOTAL_SLOTS }), async (commands, k) => {
        const real = await newReal(() => {});
        await fc.asyncModelRun(() => ({ model: newModel(), real }), commands);
        const direct = await real.client.reset({ advanceSlots: k });
        expect(direct.status).toBe(200);
        const a = await takeSnapshot(real.client);
        expect((await real.client.reset()).status).toBe(200);
        const advanced = await real.client.advance({ slots: k });
        expect(advanced.status).toBe(200);
        const b = await takeSnapshot(real.client);
        expect(bodiesOf(a)).toEqual(bodiesOf(b));
        expect(direct.body).toEqual(advanced.body);
        if (k === TOTAL_SLOTS) expect(a.status.body.now).toBeNull();
      }),
      { seed: SEED, numRuns: 30, examples: [[[], TOTAL_SLOTS]] },
    );
  });
});

describe('操作列 M: 応答の形と区分', () => {
  {
    modelIt('TC-API-048 [API-10][API-01][API-02] すべての応答が文書に適合する', ({ kind, response, after, label }) => {
      const errors = [
        ...contractErrors(kind, response.status, response.body),
        ...contractErrors('status', after.status.status, after.status.body),
        ...contractErrors('days', after.days.status, after.days.body),
        ...after.views.flatMap((v) => contractErrors('day', v.status, v.body)),
      ];
      // 値がないときは項目を省略せず null にする
      const status = after.status.body as unknown as Record<string, unknown>;
      if (status.finished === true && !('now' in status && status.now === null)) errors.push('終了状態で now が null でない');
      for (const view of after.views) {
        for (const slot of view.body.slots) {
          const where = `${view.body.date} コマ ${slot.slot}`;
          if (slot.status !== 'ACTUAL' && slot.actual !== null) errors.push(`${where}: 未実行なのに actual がある`);
          if (view.body.state === 'FUTURE' && slot.plan !== null) errors.push(`${where}: 計画のない日に plan がある`);
        }
      }
      expect({ label, errors }).toEqual({ label, errors: [] });
    });
  }

  {
    modelIt('TC-API-049 [API-05][API-08][PLN-01] 日とコマの区分が実行済みコマ数と整合する', ({ after, model }) => {
      const finished = model.p === TOTAL_SLOTS;
      const d = Math.floor(model.p / 48);
      const c = model.p % 48;
      const stateOf = (day: number) => (finished || day < d ? 'PAST' : day === d ? 'TODAY' : 'FUTURE');
      expect(after.days.body.map((day) => day.state)).toEqual(after.days.body.map((_, day) => stateOf(day)));
      expect(after.days.body).toHaveLength(7);
      const errors: string[] = [];
      after.views.forEach((view, day) => {
        const state = stateOf(day);
        if (view.body.state !== state) errors.push(`${view.body.date}: 明細の区分 ${view.body.state}、期待 ${state}`);
        view.body.slots.forEach((slot, index) => {
          const expected = state === 'PAST' || (state === 'TODAY' && index < c) ? 'ACTUAL' : state === 'TODAY' ? 'PLANNED' : 'FORECAST';
          const ok =
            slot.status === expected &&
            (expected === 'ACTUAL'
              ? slot.actual !== null
              : expected === 'PLANNED'
                ? slot.plan !== null && slot.actual === null
                : slot.plan === null && slot.actual === null);
          if (!ok) errors.push(`${view.body.date} コマ ${index}: ${slot.status}、期待 ${expected}`);
        });
      });
      expect(errors).toEqual([]);
    });
  }
});

describe('操作列 M: 実行済みのコマの不変条件', () => {
  {
    modelIt('TC-FLW-012 [FLW-03][EXE-01][EXE-04][API-04] 残量が実行済みのコマをたどった値と一致する', ({ after }) => {
      const steps = walk(after);
      const errors = steps
        .filter((s) => s.actual.socEndWh !== s.start + (s.actual.chargeWh * 90) / 100 - s.actual.dischargeWh)
        .map((s) => `コマ ${s.index}: 開始 ${s.start} ${JSON.stringify(s.actual)}`);
      expect(errors).toEqual([]);
      const last = steps.length > 0 ? at(steps, steps.length - 1).actual.socEndWh : 5000;
      expect(after.status.body.socWh).toBe(last);
      expect(after.status.body.socPercent).toBe(last / 100);
    });
  }

  {
    modelIt('TC-EQP-017 [EQP-02][EQP-03][EQP-05][FLW-02][FLW-04] 実行済みの全コマが設備と収支の制約を満たす', ({ after }) => {
      const errors = walk(after)
        .filter(({ actual: a }) => {
          const ok =
            a.socEndWh >= 0 &&
            a.socEndWh <= CAPACITY_WH &&
            a.chargeWh >= 0 &&
            a.chargeWh <= MAX_CHARGE_WH &&
            a.dischargeWh >= 0 &&
            a.dischargeWh <= MAX_DISCHARGE_WH &&
            (a.chargeWh === 0 || a.dischargeWh === 0) &&
            a.loadWh + a.chargeWh + a.exportWh === a.pvWh + a.dischargeWh + a.importWh &&
            a.dischargeWh <= Math.max(a.loadWh - a.pvWh, 0) &&
            (a.dischargeWh === 0 || a.exportWh === 0);
          return !ok;
        })
        .map((s) => `コマ ${s.index}: ${JSON.stringify(s.actual)}`);
      expect(errors).toEqual([]);
    });
  }

  {
    modelIt('TC-SET-028 [SET-03][SET-04] 停電時用の残量を何度変えても、放電で残量が実行時の確保量を下回らない', (ctx) => {
      const errors = withSettings(ctx)
        .filter(({ start, actual, settings }) => {
          const reserve = settings.reservePercent * 100;
          if (actual.dischargeWh > 0 && actual.socEndWh < reserve) return true;
          return start <= reserve && actual.dischargeWh !== 0;
        })
        .map((s) => `コマ ${s.index}: 開始 ${s.start} 確保 ${s.settings.reservePercent}% ${JSON.stringify(s.actual)}`);
      expect(errors).toEqual([]);
    });
  }

  {
    let checked = 0;
    const reached = () => expect(checked).toBeGreaterThan(0);
    modelIt('TC-CTL-026 [CTL-02][CTL-03][CTL-04] 待機・自家消費で実行した各コマの充放電が制御の式どおりである', (ctx) => {
      const errors: string[] = [];
      for (const { index, start, actual, settings } of withSettings(ctx)) {
        if (settings.mode === 'OPTIMIZED') continue;
        checked++;
        const reserve = settings.reservePercent * 100;
        const { loadWh: load, pvWh: pv } = actual;
        let charge = 0;
        let discharge = 0;
        if (settings.mode === 'SELF_CONSUMPTION') {
          if (pv > load) charge = Math.min(Math.floor((pv - load) / 100) * 100, MAX_CHARGE_WH, room(start));
          else discharge = Math.min(load - pv, MAX_DISCHARGE_WH, Math.max(start - reserve, 0));
        }
        if (actual.chargeWh !== charge || actual.dischargeWh !== discharge) {
          errors.push(`コマ ${index} ${settings.mode}: 開始 ${start} 確保 ${reserve} 期待 充電 ${charge} 放電 ${discharge} ${JSON.stringify(actual)}`);
        }
      }
      expect(errors).toEqual([]);
    }, { reached });
  }

  {
    let checked = 0;
    const reached = () => expect(checked).toBeGreaterThan(0);
    modelIt('TC-CTL-027 [CTL-05][CTL-06][CTL-07][PLN-10] 最適化で実行した各コマの充放電が、残った計画と制御の式から求めた値に一致する', (ctx) => {
      const errors: string[] = [];
      for (const { index, start, actual, plan, settings } of withSettings(ctx)) {
        if (settings.mode !== 'OPTIMIZED') continue;
        checked++;
        if (plan === null) {
          errors.push(`コマ ${index}: 実行済みなのに計画がない`);
          continue;
        }
        const reserve = settings.reservePercent * 100;
        let charge = 0;
        let discharge = 0;
        if (plan.dischargeWh > 0) {
          discharge = Math.min(plan.dischargeWh, Math.max(actual.loadWh - actual.pvWh, 0), Math.max(start - reserve, 0));
        } else if (plan.chargeWh > 0) {
          charge = Math.min(plan.chargeWh, room(start));
        }
        if (actual.chargeWh !== charge || actual.dischargeWh !== discharge) {
          errors.push(`コマ ${index}: 開始 ${start} 確保 ${reserve} 計画 ${JSON.stringify(plan)} 期待 充電 ${charge} 放電 ${discharge} ${JSON.stringify(actual)}`);
        }
      }
      expect(errors).toEqual([]);
    }, { reached });
  }

  {
    modelIt('TC-SUM-023 [SUM-01] 日ごとの合計が実行済みのコマの実績の合計と一致する', ({ after, model }) => {
      const d = Math.floor(model.p / 48);
      after.views.forEach((view, day) => {
        const flows = view.body.slots.flatMap((s) => (s.status === 'ACTUAL' && s.actual ? [s.actual] : []));
        const { loadWh, pvWh, importWh, exportWh, chargeWh, dischargeWh, actualSlots: count } = view.body.summary;
        expect({ date: view.body.date, loadWh, pvWh, importWh, exportWh, chargeWh, dischargeWh, count }).toEqual({
          date: view.body.date,
          loadWh: sum(flows.map((f) => f.loadWh)),
          pvWh: sum(flows.map((f) => f.pvWh)),
          importWh: sum(flows.map((f) => f.importWh)),
          exportWh: sum(flows.map((f) => f.exportWh)),
          chargeWh: sum(flows.map((f) => f.chargeWh)),
          dischargeWh: sum(flows.map((f) => f.dischargeWh)),
          count: day < d ? 48 : day === d ? model.p % 48 : 0,
        });
        expect(flows).toHaveLength(count);
      });
    });
  }
});

describe('操作列 M: 計画と更新履歴', () => {
  {
    const slotsOf = (m: Model, day: number) => m.changes.filter((c) => c.day === day).map((c) => c.slot).sort((a, b) => a - b);
    modelIt('TC-PLN-032 [PLN-02][PLN-03][PLN-06][PLN-09] 更新履歴が参照モデルの記録（日次、値が変わった設定変更）と一致する', ({ after, model, label }) => {
      const finished = model.p === TOTAL_SLOTS;
      const d = Math.floor(model.p / 48);
      const c = model.p % 48;
      after.views.forEach((view, day) => {
        const where = `${label} の後 ${view.body.date}`;
        const by = (reason: string) => view.body.replans.filter((r) => r.reason === reason).map((r) => r.slot);
        const started = finished || day <= d;
        if (!started) expect(view.body.replans, where).toEqual([]);
        expect(by('DAILY'), `${where} DAILY`).toEqual(started ? [0] : []);
        expect(by('SETTINGS').sort((a, b) => a - b), `${where} SETTINGS`).toEqual(slotsOf(model, day));
        const deviation = by('DEVIATION');
        expect(deviation.length, `${where} DEVIATION`).toBeLessThanOrEqual(1);
        for (const slot of deviation) {
          expect(slot).toBeGreaterThanOrEqual(1);
          expect(slot).toBeLessThanOrEqual(!finished && day === d ? c : 47);
        }
        expect(view.body.replans).toHaveLength(by('DAILY').length + by('SETTINGS').length + deviation.length);
      });
    });
  }

  {
    let checked = 0;
    const reached = () => expect(checked).toBeGreaterThan(0);
    modelIt('TC-PLN-033 [PLN-03][OPT-03][SET-03][PLN-08] 設定を変えて立て直した計画が現在の残量から連続し、新しい確保量を守る', ({ kind, verdict, settingsChanged, before, after, model }) => {
      if (kind !== 'settings' || verdict.status !== 200 || !settingsChanged) return;
      checked++;
      const d = Math.floor(model.p / 48);
      const c = model.p % 48;
      const today = at(after.views, d).body;
      const reserve = model.reservePercent * 100;
      const errors: string[] = [];
      let soc = after.status.body.socWh;
      for (const slot of today.slots.slice(c)) {
        const plan = slot.plan;
        if (plan === null) {
          errors.push(`コマ ${slot.slot}: 計画がない`);
          continue;
        }
        if (plan.socEndWh !== soc + (plan.chargeWh * 90) / 100 - plan.dischargeWh) {
          errors.push(`コマ ${slot.slot}: 直前の残量 ${soc} から連続しない ${JSON.stringify(plan)}`);
        }
        if (plan.dischargeWh > 0 && plan.socEndWh < reserve) {
          errors.push(`コマ ${slot.slot}: 放電で確保量 ${reserve} を下回る ${JSON.stringify(plan)}`);
        }
        if (model.mode === 'STANDBY' && (plan.chargeWh !== 0 || plan.dischargeWh !== 0)) {
          errors.push(`コマ ${slot.slot}: 待機なのに充放電がある ${JSON.stringify(plan)}`);
        }
        soc = plan.socEndWh;
      }
      expect(errors).toEqual([]);
      // 実行済みのコマ 0〜c−1 の計画は変更前と同じ（PLN-10）
      expect(today.slots.slice(0, c).map((s) => s.plan)).toEqual(
        at(before.views, d).body.slots.slice(0, c).map((s) => s.plan),
      );
    }, { reached });
  }
});

// GET /api/days・/api/days/:date: 日の一覧と 1 日分の明細（API-05・07・08、FCT、TRF、PLN、SUM）
// 実績の値には依存しない内容だけを確かめる（シミュレータの実績値は仕様書にないため）。
import { describe, expect, it } from 'vitest';
import type { DayView, Flow } from '../../src/domain/types';
import { newClient } from '../helpers/api';
import { at, CAPACITY_WH, MAX_CHARGE_WH, MAX_DISCHARGE_WH, SPEC_DAYS, SPEC_PRICES, specGrid, specLoad, specPv, sum } from '../helpers/spec';

const D1 = '2026-06-01';
const D2 = '2026-06-02';
const DATES = SPEC_DAYS.map((d) => d.date);

async function dayOf(date: string, client = newClient()): Promise<DayView> {
  const res = await client.day(date);
  expect(res.status).toBe(200);
  return res.body;
}

function planOf(day: DayView, slot: number): Flow {
  const plan = at(day.slots, slot).plan;
  if (!plan) throw new Error(`コマ ${slot} に計画がありません`);
  return plan;
}

const original = (day: DayView) => day.slots.map((s) => s.forecast.pvOriginalWh);
const loads = (day: DayView) => day.slots.map((s) => s.forecast.loadWh);

describe('GET /api/days 日の一覧', () => {
  it('TC-API-012 [API-05] 初期状態では最初の日が TODAY、残りが FUTURE', async () => {
    const res = await newClient().days();
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(7);
    expect(res.body.map((d) => d.state)).toEqual(['TODAY', ...Array<string>(6).fill('FUTURE')]);
  });

  it('TC-API-013 [API-05] 日が変わると前の日が PAST、新しい日が TODAY になる', async () => {
    const client = newClient();
    await client.advance({ slots: 48 });
    const res = await client.days();
    expect(res.body.map((d) => [d.date, d.state])).toEqual([
      ['2026-06-01', 'PAST'],
      ['2026-06-02', 'TODAY'],
      ['2026-06-03', 'FUTURE'],
      ['2026-06-04', 'FUTURE'],
      ['2026-06-05', 'FUTURE'],
      ['2026-06-06', 'FUTURE'],
      ['2026-06-07', 'FUTURE'],
    ]);
  });

  it('TC-API-014 [API-05][EXE-06] 終了後はすべての日が PAST', async () => {
    const client = newClient();
    await client.advance({ slots: 336 });
    const res = await client.days();
    expect(res.body).toHaveLength(7);
    expect(res.body.map((d) => d.state)).toEqual(Array(7).fill('PAST'));
  });

  it('TC-API-015 [API-05][FCT-01][FCT-05] 日付・曜日・休日・天気予報を返す', async () => {
    const res = await newClient().days();
    expect(res.body.map((d) => d.date)).toEqual(DATES);
    // 曜日の表現は仕様書にない（質問票 Q9）。実装の表現（漢字 1 文字）で、2026-06-01 が月曜であることを確かめる
    expect(res.body.map((d) => d.weekday)).toEqual(['月', '火', '水', '木', '金', '土', '日']);
    expect(res.body.map((d) => d.holiday)).toEqual([false, false, false, false, false, true, true]);
    expect(res.body.map((d) => d.forecastWeather)).toEqual([
      { am: 'SUNNY', pm: 'SUNNY' },
      { am: 'SUNNY', pm: 'CLOUDY' },
      { am: 'SUNNY', pm: 'SUNNY' },
      { am: 'CLOUDY', pm: 'RAINY' },
      { am: 'RAINY', pm: 'CLOUDY' },
      { am: 'SUNNY', pm: 'SUNNY' },
      { am: 'CLOUDY', pm: 'SUNNY' },
    ]);
  });
});

describe('明細: 買電単価と予測（TRF-01、FCT）', () => {
  it('TC-TRF-011 [TRF-01][API-07] 休日（6/6）の買電単価が平日（6/1）と同じ', async () => {
    const client = newClient();
    const weekday = (await dayOf('2026-06-01', client)).slots.map((s) => s.price);
    const holiday = (await dayOf('2026-06-06', client)).slots.map((s) => s.price);
    expect(holiday).toHaveLength(48);
    expect(holiday).toEqual(weekday);
    expect([13, 14, 20, 34, 46].map((slot) => at(holiday, slot))).toEqual([16, 32, 26, 32, 16]);
    expect(holiday).toEqual(SPEC_PRICES);
  });

  it('TC-FCT-001 [FCT-01][FCT-03] 6/2（晴→曇）のコマ 23 は午前の晴で 1500 Wh', async () => {
    const day = await dayOf(D2);
    expect(at(day.slots, 23).forecast.pvOriginalWh).toBe(1500);
    expect(at(day.slots, 23).forecast.pvWh).toBe(1500);
  });

  it('TC-FCT-002 [FCT-01][FCT-03] 6/2（晴→曇）のコマ 24 は午後の曇で 670 Wh', async () => {
    const day = await dayOf(D2);
    expect(at(day.slots, 24).forecast.pvOriginalWh).toBe(670);
    expect(at(day.slots, 24).forecast.pvWh).toBe(670);
  });

  it('TC-FCT-003 [FCT-01][FCT-03] 6/5（雨→曇）のコマ 23 は 220、コマ 24 は 670', async () => {
    const day = await dayOf('2026-06-05');
    expect(at(day.slots, 23).forecast.pvOriginalWh).toBe(220);
    expect(at(day.slots, 24).forecast.pvOriginalWh).toBe(670);
  });

  it('TC-FCT-018 [FCT-01][FCT-03] 7 日分の当初の発電予測の日合計が天気予報どおり', async () => {
    const client = newClient();
    const totals: number[] = [];
    for (const spec of SPEC_DAYS) {
      const day = await dayOf(spec.date, client);
      totals.push(sum(original(day)));
      // コマごとにも、仕様書の式から求めた値と一致する
      expect(original(day)).toEqual(specPv(spec.am, spec.pm));
      expect(day.slots.map((s) => s.forecast.pvWh)).toEqual(specPv(spec.am, spec.pm));
    }
    expect(totals).toEqual([26700, 19320, 26700, 7910, 7910, 26700, 19320]);
  });

  it.each([
    ['TC-FCT-032', '金曜は平日パターン', '2026-06-05', 400, 200, 14600, false],
    ['TC-FCT-033', '土曜は休日パターン', '2026-06-06', 150, 450, 18700, true],
    ['TC-FCT-034', '日曜は休日パターン', '2026-06-07', 150, 450, 18700, true],
    ['TC-FCT-035', '月曜は平日パターン', '2026-06-01', 400, 200, 14600, false],
  ])('%s [FCT-05] %s（%s）', async (_id, _title, date, slot12, slot20, total, holiday) => {
    const day = await dayOf(date);
    expect(at(day.slots, 12).forecast.loadWh).toBe(slot12);
    expect(at(day.slots, 20).forecast.loadWh).toBe(slot20);
    expect(sum(loads(day))).toBe(total);
    expect(loads(day)).toEqual(specLoad(holiday));
    expect(day.holiday).toBe(holiday);
  });
});

describe('明細: 項目と区分（API-07・08）', () => {
  it('TC-API-024 [API-07][TRF-01] 48 コマの時刻と買電単価を返す', async () => {
    const day = await dayOf(D1);
    expect(day.slots).toHaveLength(48);
    expect(day.slots.map((s) => s.slot)).toEqual(Array.from({ length: 48 }, (_, i) => i));
    expect(at(day.slots, 0).time).toBe('00:00');
    expect(at(day.slots, 1).time).toBe('00:30');
    expect(at(day.slots, 47).time).toBe('23:30');
    // 全コマ: HH:MM のゼロ埋め
    day.slots.forEach((s, i) => {
      const hh = String(Math.floor(i / 2)).padStart(2, '0');
      expect(s.time).toBe(`${hh}:${i % 2 === 0 ? '00' : '30'}`);
    });
    expect([13, 14, 20, 34, 46].map((slot) => at(day.slots, slot).price)).toEqual([16, 32, 26, 32, 16]);
    expect(day.slots.map((s) => s.price)).toEqual(SPEC_PRICES);
  });

  it('TC-API-025 [API-07][OPT-05] 予測・計画・実績・集計・更新履歴を返す', async () => {
    const client = newClient();
    await client.advance({ slots: 10 });
    const day = await dayOf(D1, client);
    const flowKeys = ['chargeWh', 'dischargeWh', 'exportWh', 'importWh', 'loadWh', 'pvWh', 'socEndWh'];
    day.slots.forEach((s, i) => {
      expect(Object.keys(s.forecast).sort()).toEqual(['loadWh', 'pvOriginalWh', 'pvWh']);
      for (const value of Object.values(s.forecast)) expect(typeof value).toBe('number');
      if (!s.plan) throw new Error(`コマ ${i} に計画がありません`);
      expect(Object.keys(s.plan).sort()).toEqual(flowKeys);
      for (const value of Object.values(s.plan)) expect(typeof value).toBe('number');
      if (i <= 9) {
        if (!s.actual) throw new Error(`コマ ${i} に実績がありません`);
        expect(Object.keys(s.actual).sort()).toEqual(flowKeys);
        for (const value of Object.values(s.actual)) expect(typeof value).toBe('number');
      } else {
        expect(s.actual).toBeNull();
      }
    });
    expect(Object.keys(day.summary).sort()).toEqual([
      'actualSlots',
      'baselineCostYen',
      'chargeWh',
      'costYen',
      'dischargeWh',
      'exportWh',
      'forecastErrorPercent',
      'importWh',
      'loadWh',
      'projectedCostYen',
      'pvWh',
      'savingYen',
      'selfConsumptionPercent',
      'selfSufficiencyPercent',
    ]);
    expect(day.summary.actualSlots).toBe(10);
    expect(day.replans.length).toBeGreaterThanOrEqual(1);
    expect(at(day.replans, 0)).toMatchObject({ slot: 0, reason: 'DAILY' });
  });

  it('TC-API-026 [API-08] 実行済みのコマ 0〜9 が ACTUAL、未実行のコマ 10〜47 が PLANNED', async () => {
    const client = newClient();
    await client.advance({ slots: 10 });
    const day = await dayOf(D1, client);
    expect(day.slots.map((s) => s.status)).toEqual([
      ...Array<string>(10).fill('ACTUAL'),
      ...Array<string>(38).fill('PLANNED'),
    ]);
    expect(at(day.slots, 9).actual).not.toBeNull();
    expect(at(day.slots, 10).actual).toBeNull();
    expect(day.state).toBe('TODAY');
  });

  it('TC-API-027 [API-08][PLN-01] 計画のない未実行のコマ（6/2）が FORECAST', async () => {
    const client = newClient();
    await client.advance({ slots: 10 });
    const day = await dayOf(D2, client);
    expect(day.slots).toHaveLength(48);
    for (const s of day.slots) {
      expect(s.status).toBe('FORECAST');
      expect(s.plan).toBeNull();
      expect(s.actual).toBeNull();
    }
    expect(day.state).toBe('FUTURE');
  });

  it('TC-API-028 [API-08][PLN-10] 過去の日のコマがすべて ACTUAL で、計画も残っている', async () => {
    const client = newClient();
    const planned = (await dayOf(D1, client)).slots.map((s) => s.plan);
    await client.advance({ slots: 48 });
    const day = await dayOf(D1, client);
    expect(day.state).toBe('PAST');
    for (const s of day.slots) {
      expect(s.status).toBe('ACTUAL');
      expect(s.actual).not.toBeNull();
      expect(s.plan).not.toBeNull();
    }
    // コマ 0 は再計画の前に実行されるので、初期状態の計画がそのまま残る
    expect(at(day.slots, 0).plan).toEqual(at(planned, 0));
  });
});

describe('明細: 計画（PLN、OPT）', () => {
  it('TC-PLN-001 [PLN-01][API-08][SUM-08] 初期状態で計画を持つのは当日だけ', async () => {
    const client = newClient();
    const today = await dayOf(D1, client);
    expect(today.slots).toHaveLength(48);
    for (const s of today.slots) {
      expect(s.status).toBe('PLANNED');
      expect(s.plan).not.toBeNull();
    }
    expect(typeof today.summary.projectedCostYen).toBe('number');
    const next = await dayOf(D2, client);
    expect(next.slots).toHaveLength(48);
    for (const s of next.slots) {
      expect(s.status).toBe('FORECAST');
      expect(s.plan).toBeNull();
    }
    expect(next.replans).toEqual([]);
    expect(next.summary.projectedCostYen).toBeNull();
  });

  it('TC-PLN-029 [PLN-09][EXE-01] 初期状態の更新履歴は日次計画の 1 件', async () => {
    const day = await dayOf(D1);
    expect(day.replans).toHaveLength(1);
    const event = at(day.replans, 0);
    expect(event.slot).toBe(0);
    expect(event.reason).toBe('DAILY');
    // 時刻の項目があること。値の意味は質問票 Q5
    expect(typeof event.time).toBe('string');
  });

  it('TC-OPT-024 [OPT-01][SUM-08][PLN-02] 初期状態の 6/1 の見込み電気代が、蓄電池を使わない場合の 37 円以下', async () => {
    const day = await dayOf(D1);
    // 充放電なしの場合のコスト（37240 ミリ円）を仕様書の表から求める
    const load = specLoad(false);
    const pv = specPv('SUNNY', 'SUNNY');
    const idle = sum(
      load.map((l, i) => {
        const grid = specGrid(l, at(pv, i), 0, 0);
        return grid.importWh * at(SPEC_PRICES, i) - grid.exportWh * 9;
      }),
    );
    expect(idle).toBe(37240);
    const projected = day.summary.projectedCostYen;
    if (projected === null) throw new Error('見込み電気代が null');
    expect(projected).toBeLessThanOrEqual(37);
    // 見込み電気代は計画の買電・売電から求めたコスト合計を丸めた値（SUM-08、TRF-03）
    const planCost = sum(day.slots.map((s, i) => planOf(day, i).importWh * s.price - planOf(day, i).exportWh * 9));
    expect(planCost).toBeLessThanOrEqual(idle);
    expect(projected).toBe(Math.round(planCost / 1000));
  });

  it('TC-PLN-023 [PLN-08][CTL-03][CTL-04][SUM-08] 自家消費モードの計画が予測に CTL-03・04 を順に適用した見込みである', async () => {
    const client = newClient();
    expect((await client.putSettings({ mode: 'SELF_CONSUMPTION' })).status).toBe(200);
    const day = await dayOf(D1, client);

    expect(planOf(day, 0)).toMatchObject({ dischargeWh: 150, chargeWh: 0, socEndWh: 4850 });
    expect(planOf(day, 10)).toMatchObject({ dischargeWh: 80, chargeWh: 0, socEndWh: 3420 });
    expect(planOf(day, 11)).toMatchObject({ dischargeWh: 0, chargeWh: 100, socEndWh: 3510 });
    expect(planOf(day, 12)).toMatchObject({ dischargeWh: 0, chargeWh: 0, exportWh: 20 });
    expect(planOf(day, 16)).toMatchObject({ chargeWh: 800, exportWh: 0, socEndWh: 4950 });
    expect(planOf(day, 21)).toMatchObject({ chargeWh: 1200, exportWh: 50, socEndWh: 9720 });
    expect(planOf(day, 22)).toMatchObject({ chargeWh: 300, exportWh: 970, socEndWh: 9990 });
    expect(planOf(day, 23)).toMatchObject({ chargeWh: 0, exportWh: 1300 });
    expect(planOf(day, 35)).toMatchObject({ dischargeWh: 80, chargeWh: 0 });
    expect(planOf(day, 47)).toMatchObject({ dischargeWh: 350, chargeWh: 0, socEndWh: 3630 });

    // 48 コマすべてを、仕様書の規則（CTL-01・03・04、FLW-01・03）を予測に順に適用した値と比べる
    const load = specLoad(false);
    const pv = specPv('SUNNY', 'SUNNY');
    let soc = 5000;
    for (let slot = 0; slot < 48; slot++) {
      const l = at(load, slot);
      const p = at(pv, slot);
      let charge = 0;
      let discharge = 0;
      if (p > l) {
        const room = Math.floor((CAPACITY_WH - soc) / 90) * 100;
        charge = Math.min(Math.floor((p - l) / 100) * 100, MAX_CHARGE_WH, room);
      } else {
        discharge = Math.min(l - p, MAX_DISCHARGE_WH, Math.max(soc - 2000, 0));
      }
      soc = soc + (charge * 90) / 100 - discharge;
      const plan = planOf(day, slot);
      expect(plan.chargeWh + 0).toBe(charge);
      expect(plan.dischargeWh + 0).toBe(discharge);
      expect({ importWh: plan.importWh, exportWh: plan.exportWh }).toEqual(specGrid(l, p, charge, discharge));
      expect(plan.socEndWh).toBe(soc);
    }

    const plans = day.slots.map((_, i) => planOf(day, i));
    expect(sum(plans.map((f) => f.chargeWh))).toBe(7300);
    expect(sum(plans.map((f) => f.dischargeWh))).toBe(7940);
    expect(sum(plans.map((f) => f.importWh))).toBe(0);
    expect(sum(plans.map((f) => f.exportWh))).toBe(12740);
    expect(day.summary.projectedCostYen).toBe(-115);
    expect(day.replans.map((r) => [r.slot, r.reason])).toEqual([
      [0, 'DAILY'],
      [0, 'SETTINGS'],
    ]);
  });

  it('TC-PLN-024 [PLN-08][CTL-02][SUM-08] 待機モードの計画が充放電なしの見込みである', async () => {
    const client = newClient();
    expect((await client.putSettings({ mode: 'STANDBY' })).status).toBe(200);
    const day = await dayOf(D1, client);
    const load = specLoad(false);
    const pv = specPv('SUNNY', 'SUNNY');
    for (let slot = 0; slot < 48; slot++) {
      const plan = planOf(day, slot);
      expect(plan).toMatchObject({ chargeWh: 0, dischargeWh: 0, socEndWh: 5000 });
      expect({ importWh: plan.importWh, exportWh: plan.exportWh }).toEqual(specGrid(at(load, slot), at(pv, slot), 0, 0));
    }
    expect(planOf(day, 0)).toMatchObject({ importWh: 150, exportWh: 0 });
    expect(planOf(day, 23)).toMatchObject({ importWh: 0, exportWh: 1300 });
    expect(day.summary.projectedCostYen).toBe(37);
  });

  it('TC-PLN-034 [PLN-08][PLN-03][OPT-01] 待機から最適化に戻すと、計画が見込みから最適化の計画に戻る', async () => {
    const client = newClient();
    const total = (day: DayView) => sum(day.slots.map((_, i) => planOf(day, i).chargeWh + planOf(day, i).dischargeWh));
    const before = await dayOf(D1, client);
    expect(before.summary.projectedCostYen).not.toBeNull();

    expect((await client.putSettings({ mode: 'STANDBY' })).status).toBe(200);
    const standby = await dayOf(D1, client);
    expect(total(standby)).toBe(0);
    expect(standby.summary.projectedCostYen).toBe(37);

    expect((await client.putSettings({ mode: 'OPTIMIZED' })).status).toBe(200);
    const after = await dayOf(D1, client);
    expect(after.replans.map((r) => [r.slot, r.reason])).toEqual([
      [0, 'DAILY'],
      [0, 'SETTINGS'],
      [0, 'SETTINGS'],
    ]);
    // 開始残量・確保量・予測が同じなので、最小コストとその中での最小の総合計は 1 つに決まる（配分は質問票 Q3 のため比べない）
    expect(after.summary.projectedCostYen).toBe(before.summary.projectedCostYen);
    expect(total(after)).toBe(total(before));
    expect(after.summary.projectedCostYen).toBeLessThanOrEqual(37);
  });
});

describe('明細: 集計（SUM）', () => {
  it('TC-SUM-002 [SUM-01][SUM-02][SUM-05][SUM-06][SUM-07] 実行済みコマがない日の集計は 0 と null', async () => {
    const day = await dayOf(D1);
    expect(day.summary).toMatchObject({
      actualSlots: 0,
      loadWh: 0,
      pvWh: 0,
      importWh: 0,
      exportWh: 0,
      chargeWh: 0,
      dischargeWh: 0,
      costYen: 0,
      selfSufficiencyPercent: null,
      selfConsumptionPercent: null,
      forecastErrorPercent: null,
    });
  });

  it('TC-SUM-022 [SUM-08][PLN-01] 翌日以降の日（6/2、6/7）の見込み電気代は null', async () => {
    const client = newClient();
    expect((await dayOf(D2, client)).summary.projectedCostYen).toBeNull();
    expect((await dayOf('2026-06-07', client)).summary.projectedCostYen).toBeNull();
    // 当日は null ではない
    expect((await dayOf(D1, client)).summary.projectedCostYen).not.toBeNull();
  });
});

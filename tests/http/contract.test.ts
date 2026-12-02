// 応答の形を docs/openapi.json と照合する（API-10）。
// 項目の過不足は、スキーマの検証に加えて項目名の一覧でも確かめる
// （DayInfo・DayView はスキーマが追加の項目を禁じていないため。質問票 Q18 の解釈 (a)）。
import { describe, expect, it } from 'vitest';
import { newClient, type ErrorBody } from '../helpers/api';
import { contractErrors, definedStatuses, schemaErrors } from '../helpers/contract';
import { at } from '../helpers/spec';

const keys = (value: object) => Object.keys(value).sort();
const sorted = (names: string[]) => [...names].sort();

const STATUS_KEYS = sorted([
  'now',
  'finished',
  'socWh',
  'socPercent',
  'reserveWh',
  'settings',
  'battery',
  'pvCapacityW',
  'sellPrice',
]);
const DAY_INFO = ['date', 'weekday', 'holiday', 'state', 'forecastWeather'];
const FLOW_KEYS = sorted(['loadWh', 'pvWh', 'chargeWh', 'dischargeWh', 'importWh', 'exportWh', 'socEndWh']);
const SUMMARY_KEYS = sorted([
  'loadWh',
  'pvWh',
  'importWh',
  'exportWh',
  'chargeWh',
  'dischargeWh',
  'actualSlots',
  'costYen',
  'baselineCostYen',
  'savingYen',
  'selfSufficiencyPercent',
  'selfConsumptionPercent',
  'forecastErrorPercent',
  'projectedCostYen',
]);

/** Error に適合し、項目が error（code、message）ちょうどで、code が期待どおりであること */
function expectError(body: ErrorBody, code: string) {
  expect(schemaErrors('Error', body)).toEqual([]);
  expect(keys(body)).toEqual(['error']);
  expect(keys(body.error)).toEqual(['code', 'message']);
  expect(body.error.code).toBe(code);
  expect(typeof body.error.message).toBe('string');
}

describe('docs/openapi.json との照合（成功応答）', () => {
  it('TC-API-034 [API-10][API-04] GET /api/status の成功応答が Status に適合する', async () => {
    const res = await newClient().status();
    expect(res.status).toBe(200);
    expect(contractErrors('status', res.status, res.body)).toEqual([]);
    const body = res.body;
    expect(keys(body)).toEqual(STATUS_KEYS);
    if (body.now === null) throw new Error('初期状態で now が null');
    expect(keys(body.now)).toEqual(['date', 'slot', 'time']);
    expect(body.now.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isInteger(body.now.slot)).toBe(true);
    expect(body.now.slot).toBeGreaterThanOrEqual(0);
    expect(body.now.slot).toBeLessThanOrEqual(47);
    expect(body.now.time).toMatch(/^\d{2}:(00|30)$/);
    expect(keys(body.settings)).toEqual(['mode', 'reservePercent']);
    expect(['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY']).toContain(body.settings.mode);
    expect(Number.isInteger(body.settings.reservePercent)).toBe(true);
    expect(body.settings.reservePercent).toBeGreaterThanOrEqual(0);
    expect(body.settings.reservePercent).toBeLessThanOrEqual(50);
    expect(keys(body.battery)).toEqual(
      sorted(['capacityWh', 'maxChargeWh', 'maxDischargeWh', 'chargeEfficiencyPercent']),
    );
    for (const value of Object.values(body.battery)) expect(Number.isInteger(value)).toBe(true);
    expect(typeof body.finished).toBe('boolean');
    expect(typeof body.socPercent).toBe('number');
    for (const value of [body.socWh, body.reserveWh, body.pvCapacityW, body.sellPrice]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it('TC-API-035 [API-10][API-05] GET /api/days の成功応答が DayInfo の配列に適合する', async () => {
    const res = await newClient().days();
    expect(res.status).toBe(200);
    expect(contractErrors('days', res.status, res.body)).toEqual([]);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(7);
    for (const day of res.body) {
      expect(schemaErrors('DayInfo', day)).toEqual([]);
      expect(keys(day)).toEqual(sorted(DAY_INFO));
      expect(typeof day.date).toBe('string');
      expect(['日', '月', '火', '水', '木', '金', '土']).toContain(day.weekday);
      expect(typeof day.holiday).toBe('boolean');
      expect(['PAST', 'TODAY', 'FUTURE']).toContain(day.state);
      expect(keys(day.forecastWeather)).toEqual(['am', 'pm']);
      expect(['SUNNY', 'CLOUDY', 'RAINY']).toContain(day.forecastWeather.am);
      expect(['SUNNY', 'CLOUDY', 'RAINY']).toContain(day.forecastWeather.pm);
    }
  });

  it('TC-API-036 [API-10][API-07] 実績と計画が混在する日の明細が DayView に適合する', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 10 })).status).toBe(200);
    const res = await client.day('2026-06-01');
    expect(res.status).toBe(200);
    expect(contractErrors('day', res.status, res.body)).toEqual([]);
    const body = res.body;
    expect(keys(body)).toEqual(sorted([...DAY_INFO, 'slots', 'summary', 'replans']));
    expect(body.slots).toHaveLength(48);
    body.slots.forEach((slot, index) => {
      expect(keys(slot)).toEqual(sorted(['slot', 'time', 'price', 'status', 'forecast', 'plan', 'actual']));
      expect(slot.slot).toBe(index);
      expect(typeof slot.time).toBe('string');
      expect(Number.isInteger(slot.price)).toBe(true);
      expect(['ACTUAL', 'PLANNED', 'FORECAST']).toContain(slot.status);
      expect(keys(slot.forecast)).toEqual(['loadWh', 'pvOriginalWh', 'pvWh']);
      for (const value of Object.values(slot.forecast)) expect(Number.isInteger(value)).toBe(true);
      // 全コマの plan と、コマ 0〜9 の actual は Flow。コマ 10〜47 の actual は null（省略されない）
      const flows = [slot.plan];
      if (index < 10) flows.push(slot.actual);
      else expect(slot.actual).toBeNull();
      for (const flow of flows) {
        if (flow === null) throw new Error(`コマ ${index} の計画または実績が null`);
        expect(keys(flow)).toEqual(FLOW_KEYS);
        for (const value of Object.values(flow)) expect(Number.isInteger(value)).toBe(true);
      }
    });
    const summary: Record<string, unknown> = { ...body.summary };
    expect(keys(summary)).toEqual(SUMMARY_KEYS);
    for (const name of [
      'loadWh',
      'pvWh',
      'importWh',
      'exportWh',
      'chargeWh',
      'dischargeWh',
      'actualSlots',
      'costYen',
      'baselineCostYen',
      'savingYen',
    ]) {
      expect(Number.isInteger(summary[name]), name).toBe(true);
    }
    for (const name of ['selfSufficiencyPercent', 'selfConsumptionPercent', 'forecastErrorPercent']) {
      expect(summary[name] === null || typeof summary[name] === 'number', name).toBe(true);
    }
    expect(summary.projectedCostYen === null || Number.isInteger(summary.projectedCostYen)).toBe(true);
    expect(body.replans.length).toBeGreaterThan(0);
    for (const replan of body.replans) {
      expect(keys(replan)).toEqual(['reason', 'slot', 'time']);
      expect(Number.isInteger(replan.slot)).toBe(true);
      expect(typeof replan.time).toBe('string');
      expect(['DAILY', 'SETTINGS', 'DEVIATION']).toContain(replan.reason);
    }
  });

  it('TC-API-037 [API-10][API-07][PLN-01] 計画も実績もない日の明細は、値のない項目を null で返す', async () => {
    const res = await newClient().day('2026-06-02');
    expect(res.status).toBe(200);
    expect(contractErrors('day', res.status, res.body)).toEqual([]);
    const body = res.body;
    expect(body.slots).toHaveLength(48);
    for (const slot of body.slots) {
      expect(slot).toHaveProperty('plan', null);
      expect(slot).toHaveProperty('actual', null);
    }
    expect(keys(body.summary)).toEqual(SUMMARY_KEYS);
    expect(body.summary.selfSufficiencyPercent).toBeNull();
    expect(body.summary.selfConsumptionPercent).toBeNull();
    expect(body.summary.forecastErrorPercent).toBeNull();
    expect(body.summary.projectedCostYen).toBeNull();
    expect(body).toHaveProperty('replans', []);
  });

  it('TC-API-040 [API-10][SET-05] 設定の変更の成功応答が Settings に適合する', async () => {
    const res = await newClient().putSettings({ mode: 'STANDBY' });
    expect(res.status).toBe(200);
    expect(contractErrors('settings', res.status, res.body)).toEqual([]);
    expect(keys(res.body)).toEqual(['mode', 'reservePercent']);
    expect(res.body).toEqual({ mode: 'STANDBY', reservePercent: 20 });
  });

  it('TC-API-042 [API-10][API-04][EXE-06] 終了した成功応答は now を null とした Status に適合する', async () => {
    const res = await newClient().advance({ slots: 336 });
    expect(res.status).toBe(200);
    expect(contractErrors('advance', res.status, res.body)).toEqual([]);
    expect(keys(res.body)).toEqual(STATUS_KEYS);
    expect(res.body).toHaveProperty('now', null);
    expect(res.body.finished).toBe(true);
  });

  it('TC-API-045 [API-10][EXE-07] 初期化の成功応答が Status に適合する', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 60 })).status).toBe(200);
    const res = await client.reset({ advanceSlots: 3 });
    expect(res.status).toBe(200);
    expect(contractErrors('reset', res.status, res.body)).toEqual([]);
    expect(keys(res.body)).toEqual(STATUS_KEYS);
    expect(res.body.now).toEqual({ date: '2026-06-01', slot: 3, time: '01:30' });
    expect(res.body.finished).toBe(false);
  });
});

describe('docs/openapi.json との照合（エラー応答）', () => {
  it('TC-API-038 [API-10][API-01][API-06] 明細の 400 応答が Error に適合する', async () => {
    const res = await newClient().dayError('2026-02-30');
    expect(res.status).toBe(400);
    expect(contractErrors('day', res.status, res.body)).toEqual([]);
    expectError(res.body, 'INVALID_DATE');
  });

  it('TC-API-039 [API-10][API-01][API-06] 明細の 404 応答が Error に適合する', async () => {
    const res = await newClient().dayError('2026-06-08');
    expect(res.status).toBe(404);
    expect(contractErrors('day', res.status, res.body)).toEqual([]);
    expectError(res.body, 'UNKNOWN_DATE');
  });

  it('TC-API-041 [API-10][API-01][SET-02] 設定の変更の 400 応答が Error に適合する', async () => {
    const res = await newClient().putSettings<ErrorBody>({ reservePercent: 51 });
    expect(res.status).toBe(400);
    expect(contractErrors('settings', res.status, res.body)).toEqual([]);
    expectError(res.body, 'INVALID_RESERVE');
  });

  it('TC-API-043 [API-10][API-01][EXE-02] 時刻を進める操作の 400 応答が Error に適合する', async () => {
    const res = await newClient().advance<ErrorBody>({ slots: 0 });
    expect(res.status).toBe(400);
    expect(contractErrors('advance', res.status, res.body)).toEqual([]);
    expectError(res.body, 'INVALID_REQUEST');
  });

  it('TC-API-044 [API-10][API-01][EXE-03] 時刻を進める操作の 409 応答が Error に適合する', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 336 })).status).toBe(200);
    const res = await client.advance<ErrorBody>({ slots: 1 });
    expect(res.status).toBe(409);
    expect(contractErrors('advance', res.status, res.body)).toEqual([]);
    expectError(res.body, 'END_OF_DATA');
  });

  it('TC-API-046 [API-10][API-01][API-09] 初期化の 400 応答が Error に適合する', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 5 })).status).toBe(200);
    const res = await client.reset<ErrorBody>({ advanceSlots: -1 });
    expect(res.status).toBe(400);
    expect(contractErrors('reset', res.status, res.body)).toEqual([]);
    expectError(res.body, 'INVALID_REQUEST');
  });

  it('TC-API-047 [API-10][API-02][API-09] 上限を超える advanceSlots のエラー応答が文書のステータスと Error に適合する', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 5 })).status).toBe(200);
    const res = await client.reset<ErrorBody>({ advanceSlots: 337 });
    // 文書が初期化に定義しているエラーは 400 と 409。どちらになるかは質問票 Q8 に依存する
    expect(definedStatuses('reset').filter((s) => s !== 200).sort()).toEqual([400, 409]);
    expect([400, 409]).toContain(res.status);
    expect(contractErrors('reset', res.status, res.body)).toEqual([]);
    const codes: Record<number, string> = { 400: 'INVALID_REQUEST', 409: 'END_OF_DATA' };
    expectError(res.body, at([codes[res.status] ?? ''], 0));
  });
});

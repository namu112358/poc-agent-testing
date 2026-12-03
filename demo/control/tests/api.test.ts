import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATTERY, SLOTS_PER_DAY } from '../src/domain/config';
import { EnergyError, HTTP_STATUS } from '../src/domain/errors';
import type { ErrorCode } from '../src/domain/errors';
import { HomeEnergySystem } from '../src/domain/home';
import type { DayInfo, DayView, Settings, Status } from '../src/domain/types';
import { createApp } from '../src/server/app';
import { at } from './helpers';

const TOTAL_SLOTS = 7 * SLOTS_PER_DAY;
const INITIAL_NOW = { date: '2026-06-01', slot: 0, time: '00:00' };

let home: HomeEnergySystem;
let app: Hono;

beforeEach(() => {
  home = new HomeEnergySystem();
  app = createApp(home);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** JSON を本文にしたリクエスト。raw を指定すると本文をそのまま送る */
function send(method: string, path: string, body?: unknown, raw?: string): Promise<Response> {
  const init: RequestInit = { method };
  if (raw !== undefined) init.body = raw;
  else if (body !== undefined) init.body = JSON.stringify(body);
  if (init.body !== undefined) init.headers = { 'Content-Type': 'application/json' };
  return Promise.resolve(app.request(path, init));
}

async function expectJson<T>(response: Response, status = 200): Promise<T> {
  expect(response.status).toBe(status);
  expect(response.headers.get('content-type')).toMatch(/^application\/json/);
  return (await response.json()) as T;
}

async function expectError(response: Response, status: number, code: ErrorCode | 'INTERNAL_ERROR'): Promise<void> {
  const payload = await expectJson<{ error: { code: string; message: string } }>(response, status);
  expect(Object.keys(payload)).toEqual(['error']);
  expect(payload.error.code).toBe(code);
  expect(typeof payload.error.message).toBe('string');
  expect(payload.error.message).not.toBe('');
}

describe('エラーコードと HTTP ステータス', () => {
  it.each<[ErrorCode, number]>([
    ['INVALID_REQUEST', 400],
    ['INVALID_MODE', 400],
    ['INVALID_RESERVE', 400],
    ['INVALID_DATE', 400],
    ['UNKNOWN_DATE', 404],
    ['END_OF_DATA', 409],
  ])('%s は %d', (code, status) => {
    expect(HTTP_STATUS[code]).toBe(status);
  });

  it('EnergyError はコードとメッセージを持つ Error', () => {
    const error = new EnergyError('UNKNOWN_DATE', 'データなし');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('EnergyError');
    expect(error.code).toBe('UNKNOWN_DATE');
    expect(error.message).toBe('データなし');
  });

  it.each(Object.keys(HTTP_STATUS) as ErrorCode[])('ドメインの %s は対応するステータスとエラー本文で返る', async (code) => {
    const failing = createApp({
      getStatus() {
        throw new EnergyError(code, 'テスト用のエラー');
      },
    } as unknown as HomeEnergySystem);
    const response = await failing.request('/api/status');
    expect(response.status).toBe(HTTP_STATUS[code]);
    expect(await response.json()).toEqual({ error: { code, message: 'テスト用のエラー' } });
  });

  it('想定外の例外は 500 INTERNAL_ERROR になり、内部のメッセージを返さない', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = createApp({
      getStatus() {
        throw new Error('secret detail');
      },
    } as unknown as HomeEnergySystem);
    const response = await failing.request('/api/status');
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ error: { code: 'INTERNAL_ERROR', message: '内部エラーが発生しました' } });
    expect(text).not.toContain('secret detail');
    expect(logged).toHaveBeenCalledTimes(1);
  });
});

describe('createApp', () => {
  it('引数を省略すると、初期状態のシステムで動く', async () => {
    const status = await expectJson<Status>(await createApp().request('/api/status'));
    expect(status.now).toEqual(INITIAL_NOW);
  });

  it('渡したシステムの状態を共有する', async () => {
    home.advance(5);
    const status = await expectJson<Status>(await send('GET', '/api/status'));
    expect(status.now).toEqual({ date: '2026-06-01', slot: 5, time: '02:30' });
    await send('POST', '/api/admin/advance', { slots: 2 });
    expect(home.getStatus().now?.slot).toBe(7);
  });

  it('別々のアプリは状態を共有しない', async () => {
    const other = createApp();
    await send('POST', '/api/admin/advance', { slots: 3 });
    const status = await expectJson<Status>(await other.request('/api/status'));
    expect(status.now).toEqual(INITIAL_NOW);
  });

  it.each([
    ['GET', '/api/unknown'],
    ['GET', '/'],
    ['GET', '/api'],
    ['GET', '/api/settings'],
    ['POST', '/api/settings'],
    ['POST', '/api/status'],
    ['GET', '/api/admin/advance'],
    ['GET', '/api/admin/reset'],
    ['DELETE', '/api/days/2026-06-01'],
    ['GET', '/api/days/2026-06-01/slots'],
  ])('定義のない %s %s は 404', async (method, path) => {
    const response = await send(method, path);
    expect(response.status).toBe(404);
  });
});

describe('GET /api/status', () => {
  it('初期状態を返す', async () => {
    const status = await expectJson<Status>(await send('GET', '/api/status'));
    expect(status).toEqual({
      now: INITIAL_NOW,
      finished: false,
      socWh: 5_000,
      socPercent: 50,
      reserveWh: 2_000,
      settings: { mode: 'OPTIMIZED', reservePercent: 20 },
      battery: BATTERY,
      pvCapacityW: 5_000,
      sellPrice: 9,
    });
  });

  it('ドメインの getStatus と同じ内容を返す', async () => {
    home.updateSettings({ mode: 'SELF_CONSUMPTION', reservePercent: 35 });
    home.advance(77);
    expect(await expectJson<Status>(await send('GET', '/api/status'))).toEqual(home.getStatus());
  });

  it('終了後は finished が true、now が null', async () => {
    home.advance(TOTAL_SLOTS);
    const status = await expectJson<Status>(await send('GET', '/api/status'));
    expect(status.finished).toBe(true);
    expect(status.now).toBeNull();
  });
});

describe('GET /api/days', () => {
  it('7 日分の一覧を返す', async () => {
    const days = await expectJson<DayInfo[]>(await send('GET', '/api/days'));
    expect(days).toHaveLength(7);
    expect(at(days, 0)).toEqual({
      date: '2026-06-01',
      weekday: '月',
      holiday: false,
      state: 'TODAY',
      forecastWeather: { am: 'SUNNY', pm: 'SUNNY' },
    });
    expect(at(days, 5)).toMatchObject({ date: '2026-06-06', weekday: '土', holiday: true, state: 'FUTURE' });
  });

  it('時刻を進めると state が変わる', async () => {
    await send('POST', '/api/admin/advance', { slots: SLOTS_PER_DAY * 2 });
    const days = await expectJson<DayInfo[]>(await send('GET', '/api/days'));
    expect(days.map((d) => d.state)).toEqual(['PAST', 'PAST', 'TODAY', 'FUTURE', 'FUTURE', 'FUTURE', 'FUTURE']);
  });
});

describe('GET /api/days/:date', () => {
  it('1 日分の詳細を返す', async () => {
    const day = await expectJson<DayView>(await send('GET', '/api/days/2026-06-01'));
    expect(day.date).toBe('2026-06-01');
    expect(day.state).toBe('TODAY');
    expect(day.slots).toHaveLength(SLOTS_PER_DAY);
    expect(at(day.slots, 0)).toMatchObject({ slot: 0, time: '00:00', price: 16, status: 'PLANNED', actual: null });
    expect(Object.keys(at(day.slots, 0)).sort()).toEqual(['actual', 'forecast', 'plan', 'price', 'slot', 'status', 'time']);
    expect(Object.keys(at(day.slots, 0).forecast).sort()).toEqual(['loadWh', 'pvOriginalWh', 'pvWh']);
    expect(day.replans).toEqual([{ slot: 0, time: '00:00', reason: 'DAILY' }]);
    expect(Object.keys(day.summary).sort()).toEqual(
      [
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
      ].sort(),
    );
  });

  it('ドメインの getDay と同じ内容を返す', async () => {
    home.advance(SLOTS_PER_DAY + 30);
    for (const date of ['2026-06-01', '2026-06-02', '2026-06-03']) {
      expect(await expectJson<DayView>(await send('GET', `/api/days/${date}`))).toEqual(home.getDay(date));
    }
  });

  it('未来日は計画なし・見込み電気代 null', async () => {
    const day = await expectJson<DayView>(await send('GET', '/api/days/2026-06-07'));
    expect(day.state).toBe('FUTURE');
    expect(day.slots.every((s) => s.status === 'FORECAST' && s.plan === null && s.actual === null)).toBe(true);
    expect(day.summary.projectedCostYen).toBeNull();
    expect(day.replans).toEqual([]);
  });

  it.each(['abc', '2026-6-1', '20260601', '2026-02-30', '2026-13-01', '2026-06-01T00:00'])(
    '日付が不正（%s）なら 400 INVALID_DATE',
    async (date) => {
      await expectError(await send('GET', `/api/days/${date}`), 400, 'INVALID_DATE');
    },
  );

  it.each(['2026-05-31', '2026-06-08', '2030-01-01'])('データのない日付（%s）は 404 UNKNOWN_DATE', async (date) => {
    await expectError(await send('GET', `/api/days/${date}`), 404, 'UNKNOWN_DATE');
  });
});

describe('PUT /api/settings', () => {
  it('運転モードと停電時用の残量を変更し、変更後の設定を返す', async () => {
    const settings = await expectJson<Settings>(
      await send('PUT', '/api/settings', { mode: 'SELF_CONSUMPTION', reservePercent: 30 }),
    );
    expect(settings).toEqual({ mode: 'SELF_CONSUMPTION', reservePercent: 30 });
    const status = await expectJson<Status>(await send('GET', '/api/status'));
    expect(status.settings).toEqual(settings);
    expect(status.reserveWh).toBe(3_000);
  });

  it('片方だけ指定すると、もう片方は変わらない', async () => {
    expect(await expectJson<Settings>(await send('PUT', '/api/settings', { mode: 'STANDBY' }))).toEqual({
      mode: 'STANDBY',
      reservePercent: 20,
    });
    expect(await expectJson<Settings>(await send('PUT', '/api/settings', { reservePercent: 0 }))).toEqual({
      mode: 'STANDBY',
      reservePercent: 0,
    });
  });

  it('null の項目は未指定として扱う', async () => {
    expect(
      await expectJson<Settings>(await send('PUT', '/api/settings', { mode: null, reservePercent: 50 })),
    ).toEqual({ mode: 'OPTIMIZED', reservePercent: 50 });
  });

  it('未知の項目は無視する', async () => {
    expect(
      await expectJson<Settings>(await send('PUT', '/api/settings', { mode: 'STANDBY', extra: 'x' })),
    ).toEqual({ mode: 'STANDBY', reservePercent: 20 });
  });

  it('変更すると当日の再計画（SETTINGS）が記録される', async () => {
    await send('POST', '/api/admin/advance', { slots: 12 });
    await send('PUT', '/api/settings', { mode: 'STANDBY' });
    const day = await expectJson<DayView>(await send('GET', '/api/days/2026-06-01'));
    expect(day.replans).toEqual([
      { slot: 0, time: '00:00', reason: 'DAILY' },
      { slot: 12, time: '06:00', reason: 'SETTINGS' },
    ]);
  });

  it.each([
    ['空のオブジェクト', '{}'],
    ['両方 null', '{"mode":null,"reservePercent":null}'],
    ['関係のない項目だけ', '{"foo":1}'],
    ['空の本文', ''],
    ['JSON でない', 'mode=STANDBY'],
    ['壊れた JSON', '{"mode":"STANDBY"'],
    ['配列', '[{"mode":"STANDBY"}]'],
    ['null', 'null'],
    ['文字列', '"STANDBY"'],
    ['数値', '20'],
    ['真偽値', 'true'],
  ])('本文が %s なら 400 INVALID_REQUEST', async (_label, raw) => {
    await expectError(await send('PUT', '/api/settings', undefined, raw), 400, 'INVALID_REQUEST');
    expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it.each(['ECO', 'standby', '', 1, true, ['STANDBY']])('運転モードが不正（%j）なら 400 INVALID_MODE', async (mode) => {
    await expectError(await send('PUT', '/api/settings', { mode }), 400, 'INVALID_MODE');
    expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it.each([-1, 51, 20.5, '20', true, [20], 1e3])(
    '停電時用の残量が不正（%j）なら 400 INVALID_RESERVE',
    async (reservePercent) => {
      await expectError(await send('PUT', '/api/settings', { reservePercent }), 400, 'INVALID_RESERVE');
      expect(home.getStatus().settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    },
  );

  it('境界値 0 と 50 は受け付ける', async () => {
    expect((await send('PUT', '/api/settings', { reservePercent: 0 })).status).toBe(200);
    expect((await send('PUT', '/api/settings', { reservePercent: 50 })).status).toBe(200);
  });

  it('Content-Type がなくても本文が JSON なら受け付ける', async () => {
    const response = await app.request('/api/settings', { method: 'PUT', body: '{"mode":"STANDBY"}' });
    expect(response.status).toBe(200);
  });
});

describe('POST /api/admin/advance', () => {
  it('指定したコマ数だけ進め、進めた後の状態を返す', async () => {
    const status = await expectJson<Status>(await send('POST', '/api/admin/advance', { slots: 26 }));
    expect(status.now).toEqual({ date: '2026-06-01', slot: 26, time: '13:00' });
    expect(status).toEqual(home.getStatus());
  });

  it('進めたコマは実績として参照できる', async () => {
    await send('POST', '/api/admin/advance', { slots: 3 });
    const day = await expectJson<DayView>(await send('GET', '/api/days/2026-06-01'));
    expect(day.slots.map((s) => s.status).slice(0, 5)).toEqual(['ACTUAL', 'ACTUAL', 'ACTUAL', 'PLANNED', 'PLANNED']);
    expect(day.summary.actualSlots).toBe(3);
    expect(at(day.slots, 0).actual).not.toBeNull();
  });

  it('全コマ数ちょうどまで進められる', async () => {
    const status = await expectJson<Status>(await send('POST', '/api/admin/advance', { slots: TOTAL_SLOTS }));
    expect(status.finished).toBe(true);
    expect(status.now).toBeNull();
  });

  it.each([
    ['slots なし', '{}'],
    ['0', '{"slots":0}'],
    ['負の数', '{"slots":-1}'],
    ['小数', '{"slots":1.5}'],
    ['文字列', '{"slots":"3"}'],
    ['null', '{"slots":null}'],
    ['真偽値', '{"slots":true}'],
    ['全コマ数 + 1', `{"slots":${TOTAL_SLOTS + 1}}`],
    ['空の本文', ''],
    ['JSON でない', 'slots=3'],
    ['配列', '[3]'],
    ['数値だけ', '3'],
    ['null だけ', 'null'],
  ])('本文が %s なら 400 INVALID_REQUEST で、時刻は進まない', async (_label, raw) => {
    await expectError(await send('POST', '/api/admin/advance', undefined, raw), 400, 'INVALID_REQUEST');
    expect(home.getStatus().now).toEqual(INITIAL_NOW);
  });

  it('データの終わりを超える場合は 409 END_OF_DATA で、時刻は進まない', async () => {
    await send('POST', '/api/admin/advance', { slots: 10 });
    await expectError(await send('POST', '/api/admin/advance', { slots: TOTAL_SLOTS - 9 }), 409, 'END_OF_DATA');
    expect(home.getStatus().now).toEqual({ date: '2026-06-01', slot: 10, time: '05:00' });
  });

  it('終了後は 409 END_OF_DATA', async () => {
    await send('POST', '/api/admin/advance', { slots: TOTAL_SLOTS });
    await expectError(await send('POST', '/api/admin/advance', { slots: 1 }), 409, 'END_OF_DATA');
  });
});

describe('POST /api/admin/reset', () => {
  beforeEach(() => {
    home.updateSettings({ mode: 'STANDBY', reservePercent: 45 });
    home.advance(100);
  });

  it.each([
    ['本文なし', undefined],
    ['空のオブジェクト', '{}'],
    ['advanceSlots: 0', '{"advanceSlots":0}'],
    ['advanceSlots: null', '{"advanceSlots":null}'],
    ['関係のない項目だけ', '{"slots":5}'],
  ])('%s なら初期状態に戻し、その状態を返す', async (_label, raw) => {
    const status = await expectJson<Status>(await send('POST', '/api/admin/reset', undefined, raw));
    expect(status).toEqual(new HomeEnergySystem().getStatus());
    expect(home.getStatus()).toEqual(status);
    expect(home.getDay('2026-06-01')).toEqual(new HomeEnergySystem().getDay('2026-06-01'));
  });

  it('advanceSlots を指定すると、初期状態からその数だけ進めた状態になる', async () => {
    const expected = new HomeEnergySystem();
    expected.advance(2 * SLOTS_PER_DAY + 26);
    const status = await expectJson<Status>(
      await send('POST', '/api/admin/reset', { advanceSlots: 2 * SLOTS_PER_DAY + 26 }),
    );
    expect(status).toEqual(expected.getStatus());
    expect(status.now).toEqual({ date: '2026-06-03', slot: 26, time: '13:00' });
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(home.getDay('2026-06-03')).toEqual(expected.getDay('2026-06-03'));
  });

  it('advanceSlots に全コマ数を指定すると終了状態になる', async () => {
    const status = await expectJson<Status>(await send('POST', '/api/admin/reset', { advanceSlots: TOTAL_SLOTS }));
    expect(status.finished).toBe(true);
  });

  it.each([
    ['負の数', '{"advanceSlots":-1}'],
    ['小数', '{"advanceSlots":1.5}'],
    ['文字列', '{"advanceSlots":"10"}'],
    ['真偽値', '{"advanceSlots":true}'],
    ['JSON でない', 'reset'],
    ['壊れた JSON', '{"advanceSlots":'],
    ['配列', '[]'],
    ['null だけ', 'null'],
    ['数値だけ', '10'],
  ])('本文が %s なら 400 INVALID_REQUEST で、状態は変わらない', async (_label, raw) => {
    const before = home.getStatus();
    await expectError(await send('POST', '/api/admin/reset', undefined, raw), 400, 'INVALID_REQUEST');
    expect(home.getStatus()).toEqual(before);
  });

  it('advanceSlots が全コマ数を超えると 400 INVALID_REQUEST', async () => {
    await expectError(await send('POST', '/api/admin/reset', { advanceSlots: TOTAL_SLOTS + 1 }), 400, 'INVALID_REQUEST');
  });
});

describe('一連の操作', () => {
  it('進める → 設定変更 → 進める → リセット', async () => {
    await send('POST', '/api/admin/advance', { slots: SLOTS_PER_DAY });
    await send('PUT', '/api/settings', { mode: 'SELF_CONSUMPTION', reservePercent: 10 });
    const status = await expectJson<Status>(await send('POST', '/api/admin/advance', { slots: 20 }));
    expect(status.now).toEqual({ date: '2026-06-02', slot: 20, time: '10:00' });
    expect(status.settings).toEqual({ mode: 'SELF_CONSUMPTION', reservePercent: 10 });
    expect(status.reserveWh).toBe(1_000);

    const yesterday = await expectJson<DayView>(await send('GET', '/api/days/2026-06-01'));
    expect(yesterday.state).toBe('PAST');
    expect(yesterday.summary.actualSlots).toBe(SLOTS_PER_DAY);
    const today = await expectJson<DayView>(await send('GET', '/api/days/2026-06-02'));
    expect(today.state).toBe('TODAY');
    expect(today.summary.actualSlots).toBe(20);
    expect(today.replans.map((r) => r.reason)).toEqual(['DAILY', 'SETTINGS']);

    const reset = await expectJson<Status>(await send('POST', '/api/admin/reset'));
    expect(reset.now).toEqual(INITIAL_NOW);
    expect(reset.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });
});

// POST /api/admin/advance・reset: 時刻の進行（EXE）と初期化（API-09）
import { describe, expect, it } from 'vitest';
import { type Client, type ErrorBody, newClient } from '../helpers/api';

const D1 = '2026-06-01';
const D2 = '2026-06-02';
const D7 = '2026-06-07';

async function expectNow(client: Client, date: string, slot: number) {
  const status = await client.status();
  expect(status.body.now).toMatchObject({ date, slot });
  expect(status.body.finished).toBe(false);
}

async function expectFinished(client: Client) {
  const status = await client.status();
  expect(status.body.finished).toBe(true);
  expect(status.body.now).toBeNull();
}

async function expectAdvanceRejected(client: Client, body: unknown, httpStatus: number, code: string) {
  const res = await client.advance<ErrorBody>(body);
  expect(res.status).toBe(httpStatus);
  expect(res.body.error.code).toBe(code);
}

describe('EXE-02 進めるコマ数', () => {
  it('TC-EXE-002 [EXE-02][API-02] コマ数 0 は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectAdvanceRejected(client, { slots: 0 }, 400, 'INVALID_REQUEST');
    await expectNow(client, D1, 0);
  });

  it('TC-EXE-003 [EXE-02][API-04] 1 コマ進められる', async () => {
    const client = newClient();
    const res = await client.advance({ slots: 1 });
    expect(res.status).toBe(200);
    expect(res.body.now).toEqual({ date: D1, slot: 1, time: '00:30' });
    expect((await client.status()).body.now).toEqual({ date: D1, slot: 1, time: '00:30' });
  });

  it('TC-EXE-004 [EXE-02][EXE-06] 初期状態から 336 コマ進められ、終了状態になる', async () => {
    const client = newClient();
    const res = await client.advance({ slots: 336 });
    expect(res.status).toBe(200);
    expect(res.body.finished).toBe(true);
    await expectFinished(client);
  });

  it('TC-EXE-005 [EXE-02][EXE-03] コマ数 337 は INVALID_REQUEST（END_OF_DATA ではない）', async () => {
    const client = newClient();
    await expectAdvanceRejected(client, { slots: 337 }, 400, 'INVALID_REQUEST');
    await expectNow(client, D1, 0);
  });

  it('TC-EXE-006 [EXE-02] 整数でないコマ数 1.5 は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectAdvanceRejected(client, { slots: 1.5 }, 400, 'INVALID_REQUEST');
    await expectNow(client, D1, 0);
  });

  it('TC-EXE-007 [EXE-02] 負のコマ数 −1 は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectAdvanceRejected(client, { slots: -1 }, 400, 'INVALID_REQUEST');
    await expectNow(client, D1, 0);
  });

  it('TC-EXE-008 [EXE-02] コマ数の指定がない要求は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectAdvanceRejected(client, {}, 400, 'INVALID_REQUEST');
    await expectNow(client, D1, 0);
  });
});

describe('EXE-03・06 データの終わり', () => {
  it('TC-EXE-009 [EXE-03][API-02] 残りコマ数を 1 超える指定は END_OF_DATA で、1 コマも実行されない', async () => {
    const client = newClient();
    await client.advance({ slots: 1 });
    await expectAdvanceRejected(client, { slots: 336 }, 409, 'END_OF_DATA');
    await expectNow(client, D1, 1);
    const day = (await client.day(D1)).body;
    expect(day.summary.actualSlots).toBe(1);
    expect(day.slots.filter((s) => s.status === 'ACTUAL')).toHaveLength(1);
  });

  it('TC-EXE-010 [EXE-03][EXE-06] 残りコマ数ちょうど（335）の指定で終了状態になる', async () => {
    const client = newClient();
    await client.advance({ slots: 1 });
    const res = await client.advance({ slots: 335 });
    expect(res.status).toBe(200);
    expect(res.body.finished).toBe(true);
    expect(res.body.now).toBeNull();
    await expectFinished(client);
  });

  it('TC-EXE-011 [EXE-03][EXE-06] 終了状態で時刻を進めると END_OF_DATA', async () => {
    const client = newClient();
    await client.advance({ slots: 336 });
    await expectAdvanceRejected(client, { slots: 1 }, 409, 'END_OF_DATA');
    await expectFinished(client);
  });

  it('TC-EXE-017 [EXE-06][API-04] すべてのコマの実行後は終了状態で現在コマがない', async () => {
    const client = newClient();
    await client.advance({ slots: 336 });
    const status = await client.status();
    expect(status.status).toBe(200);
    expect(status.body.finished).toBe(true);
    expect(status.body.now).toBeNull();
    const last = (await client.day(D7)).body;
    expect(last.slots.map((s) => s.status)).toEqual(Array(48).fill('ACTUAL'));
    expect(last.summary.actualSlots).toBe(48);
  });
});

describe('EXE-07・API-09 初期化', () => {
  it('TC-EXE-018 [EXE-07][EXE-01] 初期化で時刻・残量・設定・計画が初期状態に戻る', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'SELF_CONSUMPTION', reservePercent: 40 });
    await client.advance({ slots: 60 });
    await expectNow(client, D2, 12);

    const res = await client.reset();
    expect(res.status).toBe(200);
    expect(res.body.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    const status = (await client.status()).body;
    expect(status.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(status.socWh).toBe(5000);
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(status.reserveWh).toBe(2000);

    const day1 = (await client.day(D1)).body;
    expect(day1.slots.map((s) => s.status)).toEqual(Array(48).fill('PLANNED'));
    expect(day1.slots.every((s) => s.actual === null)).toBe(true);
    expect(day1.replans.map((r) => [r.slot, r.reason])).toEqual([[0, 'DAILY']]);
    expect(day1.summary.actualSlots).toBe(0);
    const day2 = (await client.day(D2)).body;
    expect(day2.slots.map((s) => s.status)).toEqual(Array(48).fill('FORECAST'));
    expect(day2.replans).toEqual([]);

    // 初期化後の 6/1 の計画は、新しく作った初期状態の計画と同じ
    const fresh = (await newClient().day(D1)).body;
    expect(day1.slots.map((s) => s.plan)).toEqual(fresh.slots.map((s) => s.plan));
  });

  it('TC-EXE-019 [EXE-07][API-09] 初期化で advanceSlots=3 を指定すると初期化後に 3 コマ進む', async () => {
    const client = newClient();
    await client.advance({ slots: 60 });
    const res = await client.reset({ advanceSlots: 3 });
    expect(res.status).toBe(200);
    expect(res.body.now).toEqual({ date: D1, slot: 3, time: '01:30' });
    expect((await client.day(D1)).body.summary.actualSlots).toBe(3);
    expect((await client.day(D2)).body.summary.actualSlots).toBe(0);
  });

  it('TC-API-029 [API-09][EXE-07] advanceSlots=0 の初期化が初期状態を返す', async () => {
    const client = newClient();
    await client.advance({ slots: 60 });
    const res = await client.reset({ advanceSlots: 0 });
    expect(res.status).toBe(200);
    expect(res.body.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(res.body.socWh).toBe(5000);
    await expectNow(client, D1, 0);
  });

  it('TC-API-030 [API-09] 負の advanceSlots は拒否され、初期化されない', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    await client.advance({ slots: 5 });
    const res = await client.reset<ErrorBody>({ advanceSlots: -1 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    await expectNow(client, D1, 5);
    expect((await client.status()).body.settings.mode).toBe('STANDBY');
  });

  it('TC-API-031 [API-09] 整数でない advanceSlots は拒否され、初期化されない', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    await client.advance({ slots: 5 });
    const res = await client.reset<ErrorBody>({ advanceSlots: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    await expectNow(client, D1, 5);
    expect((await client.status()).body.settings.mode).toBe('STANDBY');
  });

  it('TC-API-032 [API-09][EXE-02] advanceSlots=336 の初期化で終了状態になる', async () => {
    const client = newClient();
    await client.advance({ slots: 60 });
    const res = await client.reset({ advanceSlots: 336 });
    expect(res.status).toBe(200);
    expect(res.body.finished).toBe(true);
    expect(res.body.now).toBeNull();
    await expectFinished(client);
  });

  it('TC-API-033 [API-09][EXE-02][EXE-03] 上限を超える advanceSlots=337 では初期状態に戻ったうえでエラーになる', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    await client.advance({ slots: 5 });
    const res = await client.reset<ErrorBody>({ advanceSlots: 337 });
    // 337 は EXE-02 の上限を超える。版 1.2 の EXE-03 は EXE-02 を満たすコマ数だけが対象なので END_OF_DATA ではない（質問票 Q8 の回答）
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    const status = (await client.status()).body;
    expect(status.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(status.socWh).toBe(5000);
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-API-050 [API-09][EXE-07] advanceSlots を指定しない空のオブジェクトでも初期化される', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    await client.advance({ slots: 5 });
    await expectNow(client, D1, 5);
    const res = await client.reset({});
    expect(res.status).toBe(200);
    const status = (await client.status()).body;
    expect(status.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(status.socWh).toBe(5000);
    expect(status.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-EXE-027 [EXE-06][EXE-07][API-05] 終了状態で初期化すると、現在コマのある初期状態に戻る', async () => {
    const client = newClient();
    await client.advance({ slots: 336 });
    await expectFinished(client);
    expect((await client.days()).body.map((d) => d.state)).toEqual(Array<string>(7).fill('PAST'));
    const res = await client.reset();
    expect(res.status).toBe(200);
    const status = (await client.status()).body;
    expect(status.finished).toBe(false);
    expect(status.now).toEqual({ date: D1, slot: 0, time: '00:00' });
    expect(status.socWh).toBe(5000);
    const days = await client.days();
    expect(days.status).toBe(200);
    expect(days.body.map((d) => [d.date, d.state])).toEqual([
      [D1, 'TODAY'],
      [D2, 'FUTURE'],
      ['2026-06-03', 'FUTURE'],
      ['2026-06-04', 'FUTURE'],
      ['2026-06-05', 'FUTURE'],
      ['2026-06-06', 'FUTURE'],
      [D7, 'FUTURE'],
    ]);
  });
});

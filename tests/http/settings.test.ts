// PUT /api/settings: 設定の変更（SET）と、設定変更による再計画（PLN-03）
import { describe, expect, it } from 'vitest';
import { type Client, type ErrorBody, newClient } from '../helpers/api';

const D1 = '2026-06-01';

async function expectSettings(client: Client, mode: string, reservePercent: number) {
  const status = await client.status();
  expect(status.body.settings).toEqual({ mode, reservePercent });
  expect(status.body.reserveWh).toBe(reservePercent * 100);
}

async function expectRejected(client: Client, body: unknown, code: string) {
  const res = await client.putSettings<ErrorBody>(body);
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe(code);
  expect(typeof res.body.error.message).toBe('string');
}

describe('SET-01・05 運転モードと項目の指定', () => {
  it('TC-SET-002 [SET-01][SET-05] 運転モードを待機に変更できる', async () => {
    const client = newClient();
    const res = await client.putSettings({ mode: 'STANDBY' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'STANDBY', reservePercent: 20 });
    await expectSettings(client, 'STANDBY', 20);
  });

  it('TC-SET-003 [SET-01][SET-05] 運転モードを自家消費に変更できる', async () => {
    const client = newClient();
    const res = await client.putSettings({ mode: 'SELF_CONSUMPTION' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'SELF_CONSUMPTION', reservePercent: 20 });
    await expectSettings(client, 'SELF_CONSUMPTION', 20);
  });

  it('TC-SET-004 [SET-01][SET-05] 待機から最適化に戻せる', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    const res = await client.putSettings({ mode: 'OPTIMIZED' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-015 [SET-05] 運転モードだけ指定したとき停電時用の残量 30 は変わらない', async () => {
    const client = newClient();
    await client.putSettings({ reservePercent: 30 });
    const res = await client.putSettings({ mode: 'STANDBY' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'STANDBY', reservePercent: 30 });
    await expectSettings(client, 'STANDBY', 30);
  });

  it('TC-SET-016 [SET-05] 停電時用の残量だけ指定したとき運転モード STANDBY は変わらない', async () => {
    const client = newClient();
    await client.putSettings({ mode: 'STANDBY' });
    const res = await client.putSettings({ reservePercent: 10 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'STANDBY', reservePercent: 10 });
    await expectSettings(client, 'STANDBY', 10);
  });

  it('TC-SET-017 [SET-05] 運転モードと停電時用の残量を同時に変更できる', async () => {
    const client = newClient();
    const res = await client.putSettings({ mode: 'SELF_CONSUMPTION', reservePercent: 35 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'SELF_CONSUMPTION', reservePercent: 35 });
    await expectSettings(client, 'SELF_CONSUMPTION', 35);
  });

  it('TC-SET-018 [SET-05] null の項目は変更されない', async () => {
    const client = newClient();
    const res = await client.putSettings({ mode: 'STANDBY', reservePercent: null });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'STANDBY', reservePercent: 20 });
    await expectSettings(client, 'STANDBY', 20);
  });

  it('TC-SET-019 [SET-05][API-02] どちらの項目もない変更は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectRejected(client, {}, 'INVALID_REQUEST');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-020 [SET-05] 両方 null の変更は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectRejected(client, { mode: null, reservePercent: null }, 'INVALID_REQUEST');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-021 [SET-05] 未知の項目だけの変更は INVALID_REQUEST', async () => {
    const client = newClient();
    await expectRejected(client, { foo: 1 }, 'INVALID_REQUEST');
    await expectSettings(client, 'OPTIMIZED', 20);
  });
});

describe('SET-02・03 停電時用の残量と確保量', () => {
  it('TC-SET-005 [SET-02][API-02] 停電時用の残量 −1 は INVALID_RESERVE', async () => {
    const client = newClient();
    await expectRejected(client, { reservePercent: -1 }, 'INVALID_RESERVE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-006 [SET-02][SET-03] 停電時用の残量 0 を設定でき、確保量は 0', async () => {
    const client = newClient();
    const res = await client.putSettings({ reservePercent: 0 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'OPTIMIZED', reservePercent: 0 });
    expect((await client.status()).body.reserveWh).toBe(0);
  });

  it('TC-SET-007 [SET-02][SET-03] 停電時用の残量 50 を設定でき、確保量は 5000', async () => {
    const client = newClient();
    const res = await client.putSettings({ reservePercent: 50 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'OPTIMIZED', reservePercent: 50 });
    expect((await client.status()).body.reserveWh).toBe(5000);
  });

  it('TC-SET-008 [SET-02][API-02] 停電時用の残量 51 は INVALID_RESERVE', async () => {
    const client = newClient();
    await expectRejected(client, { reservePercent: 51 }, 'INVALID_RESERVE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-009 [SET-02] 整数でない停電時用の残量 20.5 は INVALID_RESERVE', async () => {
    const client = newClient();
    await expectRejected(client, { reservePercent: 20.5 }, 'INVALID_RESERVE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-010 [SET-03][API-04] 停電時用の残量 33% の確保量は 3300', async () => {
    const client = newClient();
    expect((await client.putSettings({ reservePercent: 33 })).status).toBe(200);
    const status = await client.status();
    expect(status.body.reserveWh).toBe(3300);
    expect(status.body.settings.reservePercent).toBe(33);
  });
});

describe('SET-06・07 検証順序と拒否', () => {
  it('TC-SET-022 [SET-06][API-02] 未定義の運転モード ECO は INVALID_MODE', async () => {
    const client = newClient();
    await expectRejected(client, { mode: 'ECO' }, 'INVALID_MODE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-023 [SET-06] 小文字の運転モード optimized は INVALID_MODE', async () => {
    const client = newClient();
    await expectRejected(client, { mode: 'optimized' }, 'INVALID_MODE');
  });

  it('TC-SET-024 [SET-06] 運転モードと停電時用の残量の両方が不正なら INVALID_MODE', async () => {
    const client = newClient();
    await expectRejected(client, { mode: 'ECO', reservePercent: 51 }, 'INVALID_MODE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-025 [SET-06] 運転モードが正しく停電時用の残量が不正なら INVALID_RESERVE', async () => {
    const client = newClient();
    await expectRejected(client, { mode: 'STANDBY', reservePercent: 51 }, 'INVALID_RESERVE');
  });

  it('TC-SET-026 [SET-07] 一方が不正で拒否されたとき、正しいほうの項目も変更されない', async () => {
    const client = newClient();
    await expectRejected(client, { mode: 'STANDBY', reservePercent: 51 }, 'INVALID_RESERVE');
    await expectSettings(client, 'OPTIMIZED', 20);
    // 逆の組合せ（残量は正しく、運転モードが不正）でも残量は変わらない
    await expectRejected(client, { mode: 'ECO', reservePercent: 40 }, 'INVALID_MODE');
    await expectSettings(client, 'OPTIMIZED', 20);
  });

  it('TC-SET-027 [SET-07][PLN-03] 拒否された変更で計画と更新履歴が変わらない', async () => {
    const client = newClient();
    const before = (await client.day(D1)).body;
    expect(before.slots).toHaveLength(48);
    await expectRejected(client, { mode: 'STANDBY', reservePercent: 51 }, 'INVALID_RESERVE');
    const after = (await client.day(D1)).body;
    expect(after.slots.map((s) => s.plan)).toEqual(before.slots.map((s) => s.plan));
    expect(after.replans.map((r) => [r.slot, r.reason])).toEqual([[0, 'DAILY']]);
    expect(after.summary).toEqual(before.summary);
  });
});

describe('PLN-03 設定変更による再計画', () => {
  it('TC-PLN-006 [PLN-03] 現在と同じ値を指定したとき再計画されない', async () => {
    const client = newClient();
    const before = (await client.day(D1)).body;
    const res = await client.putSettings({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    const after = (await client.day(D1)).body;
    expect(after.replans.map((r) => [r.slot, r.reason])).toEqual([[0, 'DAILY']]);
    expect(after.slots.map((s) => s.plan)).toEqual(before.slots.map((s) => s.plan));
  });

  it('TC-PLN-007 [PLN-03] 2 項目のうち一方だけ値が変わる変更で再計画が 1 回だけ起きる', async () => {
    const client = newClient();
    const res = await client.putSettings({ mode: 'OPTIMIZED', reservePercent: 30 });
    expect(res.status).toBe(200);
    const day = (await client.day(D1)).body;
    expect(day.replans.map((r) => [r.slot, r.reason])).toEqual([
      [0, 'DAILY'],
      [0, 'SETTINGS'],
    ]);
  });
});

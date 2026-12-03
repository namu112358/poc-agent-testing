// API-01〜03・06: エラー応答の形式、HTTP ステータス、不正な本文、日付の検証
import { describe, expect, it } from 'vitest';
import { newClient } from '../helpers/api';

describe('API-01・02 エラー応答と HTTP ステータス', () => {
  it('TC-API-001 [API-01] エラー応答が error.code と error.message を持つ', async () => {
    const res = await newClient().putSettings<Record<string, unknown>>({ mode: 'ECO' });
    expect(res.contentType).toContain('application/json');
    expect(Object.keys(res.body)).toEqual(['error']);
    const error = res.body.error as Record<string, unknown>;
    expect(Object.keys(error).sort()).toEqual(['code', 'message']);
    expect(error.code).toBe('INVALID_MODE');
    expect(typeof error.message).toBe('string');
    expect((error.message as string).length).toBeGreaterThan(0);
  });

  it('TC-API-002 [API-02][API-06] 実在しない日付 2026-02-30 は 400・INVALID_DATE', async () => {
    const res = await newClient().dayError('2026-02-30');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE');
  });

  it('TC-API-003 [API-02][API-06] データにない日付 2026-06-08 は 404・UNKNOWN_DATE', async () => {
    const res = await newClient().dayError('2026-06-08');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('UNKNOWN_DATE');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('TC-API-004 [API-02] 成功時の HTTP ステータスが 6 つの操作すべてで 200', async () => {
    const client = newClient();
    const results = [
      await client.status(),
      await client.days(),
      await client.day('2026-06-01'),
      await client.putSettings({ mode: 'STANDBY' }),
      await client.advance({ slots: 1 }),
      await client.reset(),
    ];
    for (const res of results) {
      expect(res.status).toBe(200);
      expect(res.contentType).toContain('application/json');
      expect(res.body).toBeTypeOf('object');
    }
  });
});

describe('API-03 JSON オブジェクトとして解釈できない本文', () => {
  it('TC-API-005 [API-03][API-02] 設定の変更で壊れた JSON は INVALID_REQUEST、設定は変わらない', async () => {
    const client = newClient();
    const res = await client.putSettingsRaw('{"mode": "STAND');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-API-006 [API-03] 設定の変更で配列の本文は INVALID_REQUEST', async () => {
    const client = newClient();
    const res = await client.putSettingsRaw('[{"mode": "STANDBY"}]');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-API-007 [API-03] 時刻を進める操作で壊れた JSON は INVALID_REQUEST、現在コマは 0 のまま', async () => {
    const client = newClient();
    const res = await client.advanceRaw('{"slots": 1');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.now).toMatchObject({ date: '2026-06-01', slot: 0 });
  });

  it('TC-API-008 [API-03] 時刻を進める操作で数値だけの本文は INVALID_REQUEST、現在コマは 0 のまま', async () => {
    const client = newClient();
    const res = await client.advanceRaw('5');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.now).toMatchObject({ date: '2026-06-01', slot: 0 });
  });
});

describe('API-06 日付の検証', () => {
  it.each([
    ['TC-API-016', 'ゼロ埋めのない日付', '2026-6-1'],
    ['TC-API-017', '区切りのない日付', '20260601'],
    ['TC-API-018', '実在しない日 6/31', '2026-06-31'],
    ['TC-API-019', '13 月の日付', '2026-13-01'],
    ['TC-API-020', '日付でない文字列', 'today'],
  ])('%s [API-06] %s（%s）は 400・INVALID_DATE', async (_id, _title, date) => {
    const res = await newClient().dayError(date);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE');
  });

  it('TC-API-021 [API-06] データの最初の日の前日 2026-05-31 は 404・UNKNOWN_DATE', async () => {
    const res = await newClient().dayError('2026-05-31');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('UNKNOWN_DATE');
  });

  it('TC-API-022 [API-06] データの最初の日 2026-06-01 の明細を取得できる', async () => {
    const res = await newClient().day('2026-06-01');
    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-06-01');
    expect(res.body.slots).toHaveLength(48);
  });

  it('TC-API-023 [API-06] データの最後の日 2026-06-07 の明細を取得できる', async () => {
    const res = await newClient().day('2026-06-07');
    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-06-07');
    expect(res.body.slots).toHaveLength(48);
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----
describe('追加: API-03 本文が JSON の null', () => {
  it('TC-API-901 [API-03][API-02] 設定の変更で本文が null（オブジェクトでない）なら INVALID_REQUEST、設定は変わらない', async () => {
    const client = newClient();
    const res = await client.putSettingsRaw('null');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-API-902 [API-03][API-02] 時刻を進める操作で本文が null なら INVALID_REQUEST、現在コマは 0 のまま', async () => {
    const client = newClient();
    const res = await client.advanceRaw('null');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect((await client.status()).body.now?.slot).toBe(0);
  });
});

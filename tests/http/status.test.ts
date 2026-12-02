// GET /api/status: 状態（API-04）と、仕様値・初期値の公開（EQP、SET、EXE-01）
import { describe, expect, it } from 'vitest';
import { newClient } from '../helpers/api';

describe('GET /api/status', () => {
  it('TC-EQP-001 [EQP-01][API-04] 太陽光の定格 5000 W を返す', async () => {
    const res = await newClient().status();
    expect(res.status).toBe(200);
    expect(res.body.pvCapacityW).toBe(5000);
  });

  it('TC-EQP-003 [EQP-02][EQP-03][EQP-04][API-04] 蓄電池の仕様を返す', async () => {
    const res = await newClient().status();
    expect(res.status).toBe(200);
    expect(res.body.battery).toEqual({
      capacityWh: 10000,
      maxChargeWh: 1500,
      maxDischargeWh: 1500,
      chargeEfficiencyPercent: 90,
    });
  });

  it('TC-SET-001 [SET-01][SET-02][EXE-01] 設定の初期値は最適化・20%、確保量 2000', async () => {
    const res = await newClient().status();
    expect(res.status).toBe(200);
    expect(res.body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
    expect(res.body.reserveWh).toBe(2000);
  });

  it('TC-EXE-001 [EXE-01][API-04] 初期化直後は最初の日のコマ 0・残量 5000 Wh', async () => {
    const client = newClient();
    const reset = await client.reset();
    expect(reset.status).toBe(200);
    const res = await client.status();
    expect(res.status).toBe(200);
    expect(res.body.now).toEqual({ date: '2026-06-01', slot: 0, time: '00:00' });
    expect(res.body.finished).toBe(false);
    expect(res.body.socWh).toBe(5000);
    expect(res.body.socPercent).toBe(50);
    expect(res.body.settings).toEqual({ mode: 'OPTIMIZED', reservePercent: 20 });
  });

  it('TC-API-009 [API-04][EQP-02][TRF-02][SET-03] 初期状態の状態がすべての項目を返す', async () => {
    const res = await newClient().status();
    expect(res.status).toBe(200);
    expect(res.contentType).toContain('application/json');
    expect(res.body).toEqual({
      now: { date: '2026-06-01', slot: 0, time: '00:00' },
      finished: false,
      socWh: 5000,
      socPercent: 50,
      reserveWh: 2000,
      settings: { mode: 'OPTIMIZED', reservePercent: 20 },
      battery: { capacityWh: 10000, maxChargeWh: 1500, maxDischargeWh: 1500, chargeEfficiencyPercent: 90 },
      pvCapacityW: 5000,
      sellPrice: 9,
    });
  });

  it('TC-API-010 [API-04] 現在コマ 19 の時刻が 09:30 とゼロ埋めされる', async () => {
    const client = newClient();
    expect((await client.advance({ slots: 19 })).status).toBe(200);
    const res = await client.status();
    expect(res.body.now).toEqual({ date: '2026-06-01', slot: 19, time: '09:30' });
  });
});

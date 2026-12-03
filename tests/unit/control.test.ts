// CTL: 制御（受入可能量、待機・自家消費・最適化の各モードの充放電）
import { describe, expect, it } from 'vitest';
import { BATTERY } from '../../src/domain/config';
import { chargeRoomWh } from '../../src/domain/control';
import { step } from '../helpers/control';

describe('CTL-01 受入可能量', () => {
  it.each([
    ['TC-CTL-001', 5000, 5500],
    ['TC-CTL-002', 9910, 100],
    ['TC-CTL-003', 9920, 0],
    ['TC-CTL-004', 10000, 0],
    ['TC-CTL-005', 8650, 1500],
    ['TC-CTL-006', 8660, 1400],
  ])('%s [CTL-01] 残量 %i のとき受入可能量は %i', (_id, soc, room) => {
    expect(chargeRoomWh(soc, BATTERY)).toBe(room);
  });

  it('TC-CTL-007 [CTL-01][CTL-03] 自家消費の充電が受入可能量 500 で制限される', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1200, socWh: 9500 });
    expect(f).toMatchObject({ chargeWh: 500, dischargeWh: 0, importWh: 0, exportWh: 500, socEndWh: 9950 });
  });
});

describe('CTL-02 待機モード', () => {
  it('TC-CTL-008 [CTL-02] 余剰があっても充電しない', () => {
    const f = step({ mode: 'STANDBY', loadWh: 200, pvWh: 1000, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 800, socEndWh: 5000 });
  });

  it('TC-CTL-009 [CTL-02] 不足があっても放電しない', () => {
    const f = step({ mode: 'STANDBY', loadWh: 500, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 5000 });
  });
});

describe('CTL-03 自家消費モードの充電', () => {
  it('TC-CTL-010 [CTL-03] 余剰 990 Wh は 900 Wh 充電し、90 Wh を売電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1190, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 900, dischargeWh: 0, importWh: 0, exportWh: 90, socEndWh: 5810 });
  });

  it('TC-CTL-011 [CTL-03] 余剰 1000 Wh はそのまま充電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1200, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 5900 });
  });

  it('TC-CTL-012 [CTL-03] 余剰 90 Wh は充電しない', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 290, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 90, socEndWh: 5000 });
  });

  it('TC-CTL-013 [CTL-03] 余剰ちょうど 100 Wh は 100 Wh 充電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 300, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 100, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 5090 });
  });
});

describe('CTL-04 自家消費モードの放電', () => {
  it('TC-CTL-014 [CTL-04] 不足 150 Wh をそのまま放電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 150, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 150, importWh: 0, exportWh: 0, socEndWh: 4850 });
  });

  it('TC-CTL-015 [CTL-04][CTL-03] 消費と発電が等しいとき充電も放電もしない', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 400, pvWh: 400, socWh: 5000, reserveWh: 2000 });
    // 実装は放電量を −0 で返す。数値としては 0 なので、符号は問わず数値で比べる（reports/findings/discrepancies.md の備考）
    expect(f.dischargeWh + 0).toBe(0);
    expect(f).toMatchObject({ chargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 5000 });
  });
});

describe('CTL-05 最適化モード: 計画が放電', () => {
  const planned = { dischargeWh: 500 };

  it('TC-CTL-016 [CTL-05] 実績の不足 300 が計画 500 より小さいとき 300 だけ放電する', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 300, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 300, importWh: 0, exportWh: 0, socEndWh: 4700 });
  });

  it('TC-CTL-017 [CTL-05] 実績の不足 700 が計画 500 より大きいとき 500 だけ放電する', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 700, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 200, exportWh: 0, socEndWh: 4500 });
  });

  it('TC-CTL-018 [CTL-05][SET-03] 確保量までの余裕 200 で放電が制限される', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 700, pvWh: 0, socWh: 2200, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 200, importWh: 500, exportWh: 0, socEndWh: 2000 });
  });

  it('TC-CTL-019 [CTL-05][SET-04] 残量が確保量未満なら放電しない', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 700, pvWh: 0, socWh: 1500, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 700, exportWh: 0, socEndWh: 1500 });
  });
});

describe('CTL-06 最適化モード: 計画が充電', () => {
  const planned = { chargeWh: 1000 };

  it('TC-CTL-020 [CTL-06] 余剰がなくても計画どおり充電し、買電になる', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 200, pvWh: 0, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1200, exportWh: 0, socEndWh: 5900 });
  });

  it('TC-CTL-021 [CTL-06][CTL-01] 計画の充電が受入可能量 500 で制限される', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 200, pvWh: 0, socWh: 9500 });
    expect(f).toMatchObject({ chargeWh: 500, dischargeWh: 0, importWh: 700, exportWh: 0, socEndWh: 9950 });
  });

  it('TC-CTL-022 [CTL-06] 余剰 2000 でも計画の 1000 だけ充電する', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 0, pvWh: 2000, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 0, exportWh: 1000, socEndWh: 5900 });
  });

  it('TC-CTL-023 [CTL-06] 発電で足りない充電分 700 が買電になる', () => {
    const f = step({ mode: 'OPTIMIZED', planned, loadWh: 200, pvWh: 500, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 700, exportWh: 0, socEndWh: 5900 });
  });
});

describe('CTL-07 最適化モード: 計画が何もしない', () => {
  it('TC-CTL-024 [CTL-07] 実績に余剰があっても充電しない', () => {
    const f = step({ mode: 'OPTIMIZED', loadWh: 200, pvWh: 1000, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 800, socEndWh: 5000 });
  });

  it('TC-CTL-025 [CTL-07] 実績に不足があっても放電しない', () => {
    const f = step({ mode: 'OPTIMIZED', loadWh: 500, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 5000 });
  });
});

// ---- ミューテーションゲートで追加したケース（reports/findings/added-cases.md） ----
describe('追加: CTL-02 待機モードは計画の指示があっても充放電しない', () => {
  it('TC-CTL-901 [CTL-02] 計画が充電 1000 でも、待機モードでは充電しない', () => {
    const f = step({ mode: 'STANDBY', planned: { chargeWh: 1000 }, loadWh: 200, pvWh: 0, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 200, exportWh: 0, socEndWh: 5000 });
  });

  it('TC-CTL-902 [CTL-02] 計画が放電 500 で不足があっても、待機モードでは放電しない', () => {
    const f = step({ mode: 'STANDBY', planned: { dischargeWh: 500 }, loadWh: 700, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 700, exportWh: 0, socEndWh: 5000 });
  });
});

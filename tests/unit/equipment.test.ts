// EQP: 設備（容量、充放電量の上限、充電効率）
import { describe, expect, it } from 'vitest';
import { BATTERY } from '../../src/domain/config';
import { chargeRoomWh, storedWh } from '../../src/domain/control';
import { flow, step } from '../helpers/control';

describe('EQP-02 残量の範囲', () => {
  it('TC-EQP-005 [EQP-02][CTL-01][CTL-03] 充電で残量がちょうど容量 10000 に達する', () => {
    expect(chargeRoomWh(9910, BATTERY)).toBe(100);
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1200, socWh: 9910 });
    expect(f).toMatchObject({ chargeWh: 100, dischargeWh: 0, importWh: 0, exportWh: 900, socEndWh: 10000 });
  });

  it('TC-EQP-006 [EQP-02][CTL-04][SET-03] 放電で残量がちょうど 0 になり、負にならない', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 150, pvWh: 0, socWh: 100, reserveWh: 0 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 50, exportWh: 0, socEndWh: 0 });
  });
});

describe('EQP-03 充電量・放電量の上限', () => {
  it('TC-EQP-007 [EQP-03][CTL-03] 余剰 1400（上限未満）は 1400 充電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1600, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1400, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 6260 });
  });

  it('TC-EQP-008 [EQP-03][CTL-03] 余剰 1500（上限ちょうど）は 1500 充電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1700, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1500, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 6350 });
  });

  it('TC-EQP-009 [EQP-03][CTL-03] 余剰 1600（上限超）でも充電は 1500 まで', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 200, pvWh: 1800, socWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 1500, dischargeWh: 0, importWh: 0, exportWh: 100, socEndWh: 6350 });
  });

  it('TC-EQP-010 [EQP-03][CTL-04] 不足 1400（上限未満）は 1400 放電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 1400, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 1400, importWh: 0, exportWh: 0, socEndWh: 3600 });
  });

  it('TC-EQP-011 [EQP-03][CTL-04] 不足 1500（上限ちょうど）は 1500 放電する', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 1500, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 1500, importWh: 0, exportWh: 0, socEndWh: 3500 });
  });

  it('TC-EQP-012 [EQP-03][CTL-04] 不足 1600（上限超）でも放電は 1500 まで', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 1600, pvWh: 0, socWh: 5000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 1500, importWh: 100, exportWh: 0, socEndWh: 3500 });
  });
});

describe('EQP-04 充電効率', () => {
  it('TC-EQP-013 [EQP-04][FLW-03] 充電 1000 で残量は 5000 → 5900', () => {
    expect(flow(0, 0, 1000, 0, 5000).socEndWh).toBe(5900);
    expect(storedWh(1000, BATTERY)).toBe(900);
  });

  it('TC-EQP-014 [EQP-04][FLW-03] 充電 100 で残量は 5000 → 5090（5100 ではない）', () => {
    expect(flow(0, 0, 100, 0, 5000).socEndWh).toBe(5090);
    expect(storedWh(100, BATTERY)).toBe(90);
  });

  it('TC-EQP-015 [EQP-04][FLW-03] 放電 700 で残量は 5000 → 4300', () => {
    expect(flow(700, 0, 0, 700, 5000).socEndWh).toBe(4300);
  });
});

// FLW: 電力の流れ（差引、買電・売電、放電の制限）
import { describe, expect, it } from 'vitest';
import { flow, step } from '../helpers/control';

describe('FLW-01 差引と買電・売電', () => {
  it.each([
    ['TC-FLW-001', '差引 +300 は買電 300', 500, 200, 0, 0, 300, 0],
    ['TC-FLW-002', '差引 −300 は売電 300', 200, 1000, 500, 0, 0, 300],
    ['TC-FLW-003', '差引 0 は買電も売電も 0', 200, 1000, 800, 0, 0, 0],
    ['TC-FLW-004', '発電を超える充電の分 700 は買電', 200, 500, 1000, 0, 700, 0],
    ['TC-FLW-005', '放電が不足の一部なら残り 200 は買電', 700, 0, 0, 500, 200, 0],
    ['TC-FLW-006', '放電が不足と同じなら買電も売電も 0', 700, 0, 0, 700, 0, 0],
  ])('%s [FLW-01] %s', (_id, _title, load, pv, charge, discharge, importWh, exportWh) => {
    const f = flow(load, pv, charge, discharge);
    expect(f.importWh).toBe(importWh);
    expect(f.exportWh).toBe(exportWh);
    expect(f).toMatchObject({ loadWh: load, pvWh: pv, chargeWh: charge, dischargeWh: discharge });
  });
});

describe('FLW-04 放電は不足を超えない', () => {
  it('TC-FLW-011 [FLW-04][CTL-05] 計画が放電 500 でも実績に余剰があれば放電せず、余剰 300 だけを売電する', () => {
    const f = step({
      mode: 'OPTIMIZED',
      planned: { dischargeWh: 500 },
      loadWh: 200,
      pvWh: 500,
      socWh: 5000,
      reserveWh: 2000,
    });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 300, socEndWh: 5000 });
  });
});

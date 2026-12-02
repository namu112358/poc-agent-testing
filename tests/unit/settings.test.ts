// SET: 確保量（停電時用の残量）による放電の制限
import { describe, expect, it } from 'vitest';
import { step } from '../helpers/control';

describe('SET-03・04 確保量', () => {
  it('TC-SET-011 [SET-03][CTL-04] 放電は確保量までの 100 で止まる', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 500, pvWh: 0, socWh: 2100, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 400, exportWh: 0, socEndWh: 2000 });
  });

  it('TC-SET-012 [SET-03][CTL-04] 残量が確保量ちょうどのとき放電しない', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 500, pvWh: 0, socWh: 2000, reserveWh: 2000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 2000 });
  });

  it('TC-SET-013 [SET-04][CTL-04] 残量が確保量を下回っているとき放電も強制充電もしない', () => {
    const f = step({ mode: 'SELF_CONSUMPTION', loadWh: 400, pvWh: 0, socWh: 3510, reserveWh: 5000 });
    expect(f).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 400, exportWh: 0, socEndWh: 3510 });
  });
});

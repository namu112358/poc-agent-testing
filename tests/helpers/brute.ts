// 最適化の判定基準を、仕様書の制約から独立に書いたもの（総当たりの列挙と制約の検査）。
import { CAPACITY_WH, MAX_CHARGE_WH, MAX_DISCHARGE_WH, SELL } from './spec';

export interface BruteInput {
  loadWh: number[];
  pvWh: number[];
  prices: number[];
  initialSocWh: number;
  reserveWh: number;
}

export interface BruteResult {
  /** 最小のコスト合計（ミリ円） */
  cost: number;
  /** 最小コストの組合せの中で最小の、充電量 + 放電量の総合計 */
  throughput: number;
}

/**
 * 各コマ 31 通り（充電 0〜1500、放電 100〜1500、100 Wh 刻み）の全組合せから、
 * 制約（EQP-02〜05、FLW-04、SET-03・04）を満たすものを列挙する。
 */
export function bruteForce(input: BruteInput): BruteResult {
  let best: BruteResult = { cost: Infinity, throughput: Infinity };
  const n = input.loadWh.length;

  const visit = (slot: number, soc: number, cost: number, throughput: number): void => {
    if (slot === n) {
      if (cost < best.cost || (cost === best.cost && throughput < best.throughput)) best = { cost, throughput };
      return;
    }
    const load = input.loadWh[slot] as number;
    const pv = input.pvWh[slot] as number;
    const price = input.prices[slot] as number;
    const shortage = Math.max(load - pv, 0);
    const step = (charge: number, discharge: number): void => {
      const net = load - pv + charge - discharge;
      const slotCost = net > 0 ? net * price : net * SELL;
      visit(slot + 1, soc + (charge * 90) / 100 - discharge, cost + slotCost, throughput + charge + discharge);
    };
    for (let charge = 0; charge <= MAX_CHARGE_WH; charge += 100) {
      // EQP-02・04: 充電後の残量が容量以下
      if (soc + (charge * 90) / 100 > CAPACITY_WH) break;
      step(charge, 0);
    }
    for (let discharge = 100; discharge <= MAX_DISCHARGE_WH; discharge += 100) {
      // FLW-04: 不足を超えない。SET-03・04: 放電後の残量が確保量以上
      if (discharge > shortage || soc - discharge < input.reserveWh) break;
      step(0, discharge);
    }
  };

  visit(0, input.initialSocWh, 0, 0);
  return best;
}

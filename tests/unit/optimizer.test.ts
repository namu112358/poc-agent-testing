// OPT: 最適化（手で全候補を列挙できる 1〜2 コマの入力）
// 期待値はテスト設計の手計算による。加えて、総当たり（tests/helpers/brute.ts）の最小コストとも照合する。
import { describe, expect, it } from 'vitest';
import { BATTERY, SELL_PRICE } from '../../src/domain/config';
import { optimize, totalCostMilliYen } from '../../src/domain/optimizer';
import type { Flow } from '../../src/domain/types';
import { bruteForce } from '../helpers/brute';
import { at, specPrice, sum } from '../helpers/spec';

interface Case {
  /** 対象の最初のコマ（単価を決める） */
  from: number;
  loadWh: number[];
  pvWh?: number[];
  socWh: number;
  reserveWh: number;
  /** 総当たりとの照合を省く（コマ数が多く列挙に時間がかかる入力） */
  skipBrute?: boolean;
}

function plan(c: Case): { flows: Flow[]; cost: number; prices: number[] } {
  const prices = c.loadWh.map((_, i) => specPrice(c.from + i));
  const pvWh = c.pvWh ?? c.loadWh.map(() => 0);
  const flows = optimize({
    loadWh: c.loadWh,
    pvWh,
    prices,
    sellPrice: SELL_PRICE,
    initialSocWh: c.socWh,
    reserveWh: c.reserveWh,
    battery: BATTERY,
  });
  expect(flows).toHaveLength(c.loadWh.length);
  // 総当たりの最小コストとの一致（OPT-01）
  const cost = totalCostMilliYen(flows, prices, SELL_PRICE);
  if (!c.skipBrute) {
    const brute = bruteForce({ loadWh: c.loadWh, pvWh, prices, initialSocWh: c.socWh, reserveWh: c.reserveWh });
    expect(cost).toBe(brute.cost);
    expect(sum(flows.map((f) => f.chargeWh + f.dischargeWh))).toBe(brute.throughput);
  }
  // 計画のコストを、計画の買電・売電から独立に求めた値とも照合する（TRF-03）
  expect(cost).toBe(sum(flows.map((f, i) => f.importWh * at(prices, i) - f.exportWh * 9)));
  return { flows, cost, prices };
}

describe('OPT-01・04 コスト最小の計画', () => {
  it('TC-OPT-001 [OPT-01][OPT-03][OPT-05] 安いコマ 13 で 1000 充電し、高いコマ 14 で 900 放電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 900], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 1000, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-002 [OPT-04] コストが同じ 3200 なら充放電しない計画を選ぶ', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 100], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 100, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(3200);
  });

  it('TC-OPT-003 [OPT-01][OPT-02] 放電 200 のために効率を見込んで 300 充電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 200], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 300, dischargeWh: 0, importWh: 300, socEndWh: 2270 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 200, importWh: 0, socEndWh: 2070 });
    expect(cost).toBe(4800);
  });

  it('TC-OPT-004 [OPT-01] 使える残量 500 を単価の高いコマ 14 で放電する', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [500, 500], socWh: 2500, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, socEndWh: 2500 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 0, socEndWh: 2000 });
    expect(cost).toBe(8000);
  });

  it('TC-OPT-005 [OPT-01][OPT-04] 高いコマ 45 で充電して安いコマ 46 で放電する計画を立てない', () => {
    const { flows, cost } = plan({ from: 45, loadWh: [0, 900], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, socEndWh: 2000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 900, socEndWh: 2000 });
    expect(cost).toBe(14400);
  });

  it('TC-OPT-011 [OPT-01][OPT-03] 余剰 1000 を売らずに充電し、高いコマ 34 で 900 放電する', () => {
    const { flows, cost } = plan({ from: 33, loadWh: [0, 900], pvWh: [1000, 0], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 1000, dischargeWh: 0, importWh: 0, exportWh: 0, socEndWh: 2900 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 900, importWh: 0, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(0);
  });
});

describe('OPT-03 制約（確保量・上限・容量）', () => {
  it('TC-OPT-006 [OPT-03][SET-03] 残量が確保量ちょうどのとき放電を計画しない', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-007 [OPT-03][SET-03] 確保量を上回る 100 だけ放電を計画する', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2100, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 400, exportWh: 0, socEndWh: 2000 });
    expect(cost).toBe(12800);
  });

  it('TC-OPT-008 [OPT-03][SET-03] 確保量 0 なら不足 500 をすべて放電する', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 2000, reserveWh: 0 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 500, importWh: 0, exportWh: 0, socEndWh: 1500 });
    expect(cost).toBe(0);
  });

  it('TC-OPT-009 [OPT-03][SET-04] 開始残量が確保量未満のとき放電も強制充電も計画しない', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [500], socWh: 1000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 500, exportWh: 0, socEndWh: 1000 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-010 [OPT-03][SET-03][SET-04] 確保量未満からは充電しても得にならず、何もしない', () => {
    const { flows, cost } = plan({ from: 13, loadWh: [0, 900], socWh: 1000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 0, socEndWh: 1000 });
    expect(at(flows, 1)).toMatchObject({ chargeWh: 0, dischargeWh: 0, importWh: 900, socEndWh: 1000 });
    expect(cost).toBe(28800);
  });

  it('TC-OPT-013 [OPT-02][FLW-04] 不足 150 に対する放電は 100（200 は不足を超える）', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [150], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 100, importWh: 50, exportWh: 0, socEndWh: 4900 });
    expect(cost).toBe(1600);
  });

  it('TC-OPT-014 [OPT-03][EQP-03] 不足 2000 でも放電は 1500 まで', () => {
    const { flows, cost } = plan({ from: 34, loadWh: [2000], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 1500, importWh: 500, exportWh: 0, socEndWh: 3500 });
    expect(cost).toBe(16000);
  });

  it('TC-OPT-015 [OPT-03][EQP-02][CTL-01] 充電は容量までの 100 に制限され、放電の合計は 5000', () => {
    const { flows, cost } = plan({
      from: 13,
      loadWh: [0, 1500, 1500, 1500, 1500, 1500, 1500],
      socWh: 9910,
      reserveWh: 5000,
      skipBrute: true,
    });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 100, dischargeWh: 0, importWh: 100, socEndWh: 10000 });
    // 放電の配分は質問票 Q3 のため問わない
    expect(sum(flows.slice(1).map((f) => f.dischargeWh))).toBe(5000);
    expect(sum(flows.slice(1).map((f) => f.chargeWh))).toBe(0);
    expect(at(flows, 6).socEndWh).toBe(5000);
    expect(cost).toBe(129600);
  });
});

describe('OPT-06 対象期間の終了時の残量', () => {
  it('TC-OPT-012 [OPT-06] 最後のコマ 47 でも残量を残そうとせず 700 放電する', () => {
    const { flows, cost } = plan({ from: 47, loadWh: [700], socWh: 5000, reserveWh: 2000 });
    expect(at(flows, 0)).toMatchObject({ chargeWh: 0, dischargeWh: 700, importWh: 0, exportWh: 0, socEndWh: 4300 });
    expect(cost).toBe(0);
  });
});

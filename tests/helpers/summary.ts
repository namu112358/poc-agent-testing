// 実行済みコマの実績を直接与えて集計する補助関数。
import { summarize } from '../../src/domain/summary';
import type { Flow } from '../../src/domain/types';
import { SELL, SPEC_PRICES } from './spec';

/** 実行済みコマを指定して集計する。flows はコマ番号 → 実績 */
export function summarizeActual(flows: Record<number, Partial<Flow>>) {
  const actual: (Flow | null)[] = Array<Flow | null>(48).fill(null);
  for (const [slot, flow] of Object.entries(flows)) {
    actual[Number(slot)] = {
      loadWh: 0,
      pvWh: 0,
      chargeWh: 0,
      dischargeWh: 0,
      importWh: 0,
      exportWh: 0,
      socEndWh: 5000,
      ...flow,
    };
  }
  return summarize({
    actual,
    plan: Array<Flow | null>(48).fill(null),
    pvOriginalWh: Array<number>(48).fill(0),
    prices: SPEC_PRICES,
    sellPrice: SELL,
    projectable: true,
  });
}

import { costMilliYen } from './control';
import type { Flow, Summary, Totals } from './types';

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function milliToYen(milliYen: number): number {
  return Math.round(milliYen / 1000);
}

export interface SummaryInput {
  actual: (Flow | null)[];
  plan: (Flow | null)[];
  pvOriginalWh: number[];
  prices: number[];
  sellPrice: number;
  /** 見込み電気代を出すか（過去日・当日のみ） */
  projectable: boolean;
}

export function summarize(input: SummaryInput): Summary {
  const { actual, plan, pvOriginalWh, prices, sellPrice } = input;
  const totals: Totals = { loadWh: 0, pvWh: 0, importWh: 0, exportWh: 0, chargeWh: 0, dischargeWh: 0 };
  let actualSlots = 0;
  let cost = 0;
  let baseline = 0;
  let projected = 0;
  let forecastError = 0;

  actual.forEach((flow, slot) => {
    const price = prices[slot] as number;
    if (flow === null) {
      const planned = plan[slot];
      if (planned) projected += costMilliYen(planned.importWh, planned.exportWh, price, sellPrice);
      return;
    }
    actualSlots += 1;
    totals.loadWh += flow.loadWh;
    totals.pvWh += flow.pvWh;
    totals.importWh += flow.importWh;
    totals.exportWh += flow.exportWh;
    totals.chargeWh += flow.chargeWh;
    totals.dischargeWh += flow.dischargeWh;
    cost += costMilliYen(flow.importWh, flow.exportWh, price, sellPrice);
    // 蓄電池がない場合: 不足はすべて買電、余剰はすべて売電
    const net = flow.loadWh - flow.pvWh;
    baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice);
    forecastError += Math.abs((pvOriginalWh[slot] as number) - flow.pvWh);
  });

  return {
    ...totals,
    actualSlots,
    costYen: milliToYen(cost),
    baselineCostYen: milliToYen(baseline),
    savingYen: milliToYen(baseline - cost),
    selfSufficiencyPercent:
      totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,
    selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,
    forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,
    projectedCostYen: input.projectable ? milliToYen(cost + projected) : null,
  };
}

import { ACTION_STEP_WH } from './config';
import { computeFlow, costMilliYen, decideAction } from './control';
import type { BatterySpec, Flow, Mode } from './types';

/** 残量の刻み。消費・発電・残量はすべてこの倍数で与える */
const SOC_UNIT_WH = 10;

export interface PlanInput {
  loadWh: number[];
  pvWh: number[];
  prices: number[];
  sellPrice: number;
  initialSocWh: number;
  reserveWh: number;
  battery: BatterySpec;
}

/**
 * 総コストが最小となる充放電計画を動的計画法で求める。
 * 総コストが同じ計画が複数ある場合は、充放電量の合計が最小のものを選ぶ。
 */
export function optimize(input: PlanInput): Flow[] {
  const { loadWh, pvWh, prices, sellPrice, initialSocWh, reserveWh, battery } = input;
  const slots = loadWh.length;
  const states = battery.capacityWh / SOC_UNIT_WH + 1;
  const gainUnits = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100 / SOC_UNIT_WH;
  const stepUnits = ACTION_STEP_WH / SOC_UNIT_WH;
  const maxChargeSteps = Math.floor(battery.maxChargeWh / ACTION_STEP_WH);
  const maxDischargeSteps = Math.floor(battery.maxDischargeWh / ACTION_STEP_WH);

  // cost[t][s]: コマ t の開始時に残量 s のとき、以降の最小コスト。throughput は同コスト時の比較用
  const cost = new Float64Array((slots + 1) * states);
  const throughput = new Float64Array((slots + 1) * states);
  // 正: 充電の刻み数、負: 放電の刻み数
  const choice = new Int16Array(slots * states);

  for (let t = slots - 1; t >= 0; t--) {
    const load = loadWh[t] as number;
    const pv = pvWh[t] as number;
    const price = prices[t] as number;
    const deficit = Math.max(0, load - pv);
    const next = (t + 1) * states;

    for (let s = 0; s < states; s++) {
      const socWh = s * SOC_UNIT_WH;
      let bestCost = slotCost(load, pv, 0, 0, price, sellPrice) + (cost[next + s] as number);
      let bestThroughput = throughput[next + s] as number;
      let best = 0;

      for (let k = 1; k <= maxChargeSteps; k++) {
        const target = s + k * gainUnits;
        if (target > states - 1) break;
        const charge = k * ACTION_STEP_WH;
        const c = slotCost(load, pv, charge, 0, price, sellPrice) + (cost[next + target] as number);
        const th = charge + (throughput[next + target] as number);
        if (c < bestCost || (c === bestCost && th < bestThroughput)) {
          bestCost = c;
          bestThroughput = th;
          best = k;
        }
      }

      for (let k = 1; k <= maxDischargeSteps; k++) {
        const discharge = k * ACTION_STEP_WH;
        if (discharge > deficit || socWh - discharge < reserveWh) break;
        const target = s - k * stepUnits;
        const c = slotCost(load, pv, 0, discharge, price, sellPrice) + (cost[next + target] as number);
        const th = discharge + (throughput[next + target] as number);
        if (c < bestCost || (c === bestCost && th < bestThroughput)) {
          bestCost = c;
          bestThroughput = th;
          best = -k;
        }
      }

      cost[t * states + s] = bestCost;
      throughput[t * states + s] = bestThroughput;
      choice[t * states + s] = best;
    }
  }

  const plan: Flow[] = [];
  let socWh = initialSocWh;
  for (let t = 0; t < slots; t++) {
    const k = choice[t * states + socWh / SOC_UNIT_WH] as number;
    const action = {
      chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,
      dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,
    };
    const flow = computeFlow(loadWh[t] as number, pvWh[t] as number, action, socWh, battery);
    plan.push(flow);
    socWh = flow.socEndWh;
  }
  return plan;
}

/** 運転モードに応じた計画を作る。最適化モード以外は、予測に対して制御ルールを適用した見込み */
export function planSlots(mode: Mode, input: PlanInput): Flow[] {
  if (mode === 'OPTIMIZED') return optimize(input);
  const plan: Flow[] = [];
  let socWh = input.initialSocWh;
  for (let t = 0; t < input.loadWh.length; t++) {
    const load = input.loadWh[t] as number;
    const pv = input.pvWh[t] as number;
    const idle = { chargeWh: 0, dischargeWh: 0 };
    const action = decideAction(mode, idle, load, pv, socWh, input.reserveWh, input.battery);
    const flow = computeFlow(load, pv, action, socWh, input.battery);
    plan.push(flow);
    socWh = flow.socEndWh;
  }
  return plan;
}

/** 計画・実績の総コスト（ミリ円） */
export function totalCostMilliYen(flows: Flow[], prices: number[], sellPrice: number): number {
  return flows.reduce((sum, f, i) => sum + costMilliYen(f.importWh, f.exportWh, prices[i] as number, sellPrice), 0);
}

function slotCost(load: number, pv: number, charge: number, discharge: number, price: number, sellPrice: number) {
  const net = load - pv + charge - discharge;
  return net > 0 ? net * price : net * sellPrice;
}

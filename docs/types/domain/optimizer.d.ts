import type { BatterySpec, Flow, Mode } from './types';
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
export declare function optimize(input: PlanInput): Flow[];
/** 運転モードに応じた計画を作る。最適化モード以外は、予測に対して制御ルールを適用した見込み */
export declare function planSlots(mode: Mode, input: PlanInput): Flow[];
/** 計画・実績の総コスト（ミリ円） */
export declare function totalCostMilliYen(flows: Flow[], prices: number[], sellPrice: number): number;

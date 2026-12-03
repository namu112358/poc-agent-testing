import type { Flow, Summary } from './types';
export declare function round1(value: number): number;
export declare function milliToYen(milliYen: number): number;
export interface SummaryInput {
    actual: (Flow | null)[];
    plan: (Flow | null)[];
    pvOriginalWh: number[];
    prices: number[];
    sellPrice: number;
    /** 見込み電気代を出すか（過去日・当日のみ） */
    projectable: boolean;
}
export declare function summarize(input: SummaryInput): Summary;

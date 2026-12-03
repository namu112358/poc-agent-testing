import type { Action, BatterySpec, Flow, Mode } from './types';
/** 満充電までに受け入れられる充電量（AC 側、刻み単位に切り捨て） */
export declare function chargeRoomWh(socWh: number, battery: BatterySpec): number;
/** 蓄電池に蓄えられる量 */
export declare function storedWh(chargeWh: number, battery: BatterySpec): number;
/** 自家消費ルール: 余剰があれば充電し、不足があれば放電する */
export declare function selfConsumptionAction(loadWh: number, pvWh: number, socWh: number, reserveWh: number, battery: BatterySpec): Action;
/** 計画の指示を、実際の消費・発電・残量に合わせて制限する */
export declare function clampPlannedAction(planned: Action, loadWh: number, pvWh: number, socWh: number, reserveWh: number, battery: BatterySpec): Action;
/** 運転モードに応じて、このコマで実際に行う充放電を決める */
export declare function decideAction(mode: Mode, planned: Action, loadWh: number, pvWh: number, socWh: number, reserveWh: number, battery: BatterySpec): Action;
/** 充放電を適用した 1 コマの電力の流れ */
export declare function computeFlow(loadWh: number, pvWh: number, action: Action, socWh: number, battery: BatterySpec): Flow;
/** コスト（ミリ円）。買電量 × 買電単価 − 売電量 × 売電単価 */
export declare function costMilliYen(importWh: number, exportWh: number, price: number, sellPrice: number): number;

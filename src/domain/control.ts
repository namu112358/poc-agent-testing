import { ACTION_STEP_WH } from './config';
import type { Action, BatterySpec, Flow, Mode } from './types';

/** 満充電までに受け入れられる充電量（AC 側、刻み単位に切り捨て） */
export function chargeRoomWh(socWh: number, battery: BatterySpec): number {
  const gainPerStep = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100;
  return Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) * ACTION_STEP_WH;
}

/** 蓄電池に蓄えられる量 */
export function storedWh(chargeWh: number, battery: BatterySpec): number {
  return (chargeWh * battery.chargeEfficiencyPercent) / 100;
}

/** 自家消費ルール: 余剰があれば充電し、不足があれば放電する */
export function selfConsumptionAction(
  loadWh: number,
  pvWh: number,
  socWh: number,
  reserveWh: number,
  battery: BatterySpec,
): Action {
  const surplus = pvWh - loadWh;
  if (surplus > 0) {
    const wanted = Math.floor(surplus / ACTION_STEP_WH) * ACTION_STEP_WH;
    return { chargeWh: Math.min(wanted, battery.maxChargeWh, chargeRoomWh(socWh, battery)), dischargeWh: 0 };
  }
  return {
    chargeWh: 0,
    dischargeWh: Math.min(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh)),
  };
}

/** 計画の指示を、実際の消費・発電・残量に合わせて制限する */
export function clampPlannedAction(
  planned: Action,
  loadWh: number,
  pvWh: number,
  socWh: number,
  reserveWh: number,
  battery: BatterySpec,
): Action {
  if (planned.dischargeWh > 0) {
    const deficit = Math.max(0, loadWh - pvWh);
    return { chargeWh: 0, dischargeWh: Math.min(planned.dischargeWh, deficit, Math.max(0, socWh - reserveWh)) };
  }
  return { chargeWh: Math.min(planned.chargeWh, chargeRoomWh(socWh, battery)), dischargeWh: 0 };
}

/** 運転モードに応じて、このコマで実際に行う充放電を決める */
export function decideAction(
  mode: Mode,
  planned: Action,
  loadWh: number,
  pvWh: number,
  socWh: number,
  reserveWh: number,
  battery: BatterySpec,
): Action {
  if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };
  if (mode === 'SELF_CONSUMPTION') return selfConsumptionAction(loadWh, pvWh, socWh, reserveWh, battery);
  return clampPlannedAction(planned, loadWh, pvWh, socWh, reserveWh, battery);
}

/** 充放電を適用した 1 コマの電力の流れ */
export function computeFlow(loadWh: number, pvWh: number, action: Action, socWh: number, battery: BatterySpec): Flow {
  const net = loadWh - pvWh + action.chargeWh - action.dischargeWh;
  return {
    loadWh,
    pvWh,
    chargeWh: action.chargeWh,
    dischargeWh: action.dischargeWh,
    importWh: Math.max(0, net),
    exportWh: Math.max(0, -net),
    socEndWh: socWh + storedWh(action.chargeWh, battery) - action.dischargeWh,
  };
}

/** コスト（ミリ円）。買電量 × 買電単価 − 売電量 × 売電単価 */
export function costMilliYen(importWh: number, exportWh: number, price: number, sellPrice: number): number {
  return importWh * price - exportWh * sellPrice;
}

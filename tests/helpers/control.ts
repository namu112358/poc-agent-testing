// 制御（CTL）と電力の流れ（FLW）を 1 コマ分まとめて呼ぶ補助関数。
import { BATTERY } from '../../src/domain/config';
import { computeFlow, decideAction } from '../../src/domain/control';
import type { Action, Flow, Mode } from '../../src/domain/types';

export interface StepInput {
  mode: Mode;
  /** 最適化モードの計画。省略時は充電 0・放電 0 */
  planned?: Partial<Action>;
  loadWh: number;
  pvWh: number;
  socWh: number;
  /** 確保量（Wh）。省略時は 2000（初期値の 20%） */
  reserveWh?: number;
}

/** 制御を決め（CTL）、その結果の流れと残量（FLW）を返す */
export function step(input: StepInput): Flow {
  const planned: Action = { chargeWh: 0, dischargeWh: 0, ...input.planned };
  const action = decideAction(
    input.mode,
    planned,
    input.loadWh,
    input.pvWh,
    input.socWh,
    input.reserveWh ?? 2000,
    BATTERY,
  );
  return computeFlow(input.loadWh, input.pvWh, action, input.socWh, BATTERY);
}

/** 充放電を直接指定して流れを求める */
export function flow(loadWh: number, pvWh: number, chargeWh: number, dischargeWh: number, socWh = 5000): Flow {
  return computeFlow(loadWh, pvWh, { chargeWh, dischargeWh }, socWh, BATTERY);
}

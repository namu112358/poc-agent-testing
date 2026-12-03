export type Weather = 'SUNNY' | 'CLOUDY' | 'RAINY';
export type Mode = 'OPTIMIZED' | 'SELF_CONSUMPTION' | 'STANDBY';
export type ReplanReason = 'DAILY' | 'SETTINGS' | 'DEVIATION';
export type SlotStatus = 'ACTUAL' | 'PLANNED' | 'FORECAST';
export type DayState = 'PAST' | 'TODAY' | 'FUTURE';
export interface BatterySpec {
    capacityWh: number;
    maxChargeWh: number;
    maxDischargeWh: number;
    chargeEfficiencyPercent: number;
}
export interface Settings {
    mode: Mode;
    reservePercent: number;
}
/** 蓄電池への指示。chargeWh は充電に使う電力量（AC 側）、dischargeWh は放電量 */
export interface Action {
    chargeWh: number;
    dischargeWh: number;
}
/** 1 コマの電力の流れ */
export interface Flow extends Action {
    loadWh: number;
    pvWh: number;
    importWh: number;
    exportWh: number;
    socEndWh: number;
}
export interface ScenarioDay {
    date: string;
    forecastWeather: {
        am: Weather;
        pm: Weather;
    };
    actualLoadWh: number[];
    actualPvWh: number[];
}
export interface Scenario {
    initialSocWh: number;
    days: ScenarioDay[];
}
export interface ReplanEvent {
    slot: number;
    time: string;
    reason: ReplanReason;
}
export interface SlotView {
    slot: number;
    time: string;
    price: number;
    status: SlotStatus;
    forecast: {
        loadWh: number;
        pvWh: number;
        pvOriginalWh: number;
    };
    plan: Flow | null;
    actual: Flow | null;
}
export interface Totals {
    loadWh: number;
    pvWh: number;
    importWh: number;
    exportWh: number;
    chargeWh: number;
    dischargeWh: number;
}
export interface Summary extends Totals {
    actualSlots: number;
    costYen: number;
    baselineCostYen: number;
    savingYen: number;
    selfSufficiencyPercent: number | null;
    selfConsumptionPercent: number | null;
    forecastErrorPercent: number | null;
    /** 実績と残りコマの計画を合わせた 1 日の電気代の見込み。計画がない日は null */
    projectedCostYen: number | null;
}
export interface DayInfo {
    date: string;
    weekday: string;
    holiday: boolean;
    state: DayState;
    forecastWeather: {
        am: Weather;
        pm: Weather;
    };
}
export interface DayView extends DayInfo {
    slots: SlotView[];
    summary: Summary;
    replans: ReplanEvent[];
}
export interface Status {
    now: {
        date: string;
        slot: number;
        time: string;
    } | null;
    finished: boolean;
    socWh: number;
    socPercent: number;
    reserveWh: number;
    settings: Settings;
    battery: BatterySpec;
    pvCapacityW: number;
    sellPrice: number;
}

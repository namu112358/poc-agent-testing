import type { DayInfo, DayView, Scenario, Settings, Status } from './types';
export declare class HomeEnergySystem {
    private readonly scenario;
    private readonly prices;
    private days;
    /** 次に実行するコマの通し番号（先頭日のコマ 0 が 0） */
    private cursor;
    private socWh;
    private settings;
    constructor(scenario?: Scenario);
    /** 初期状態に戻す。advanceSlots を指定すると、その数だけコマを進めた状態にする */
    reset(advanceSlots?: number): void;
    getStatus(): Status;
    listDays(): DayInfo[];
    getDay(date: string): DayView;
    updateSettings(input: Partial<Settings>): Settings;
    /** 時刻を進め、その間のコマを実績データに対して制御・記録する */
    advance(slots: number): Status;
    private get totalSlots();
    private get reserveWh();
    private currentDay;
    private dayInfo;
    private executeSlot;
    /** 当日の発電量の累積実績が当初予測から大きく外れたら、予測を補正して再計画する（1 日 1 回まで） */
    private checkDeviation;
    private replan;
}
